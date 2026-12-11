// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! What Need for Speed shows on Discord while the player lets it: what this
//! PC's session is doing, read from the local server's `status`. Discord
//! itself is the launcher's (src/presence), which shows it under this
//! game's own Discord application.
//!
//! Only constant text leaves this module: never a driver name, save, path,
//! address or anything else a status report holds.

use super::{cli, settings::Settings};
use crate::presence::{Activity, Handle};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

const POLL: Duration = Duration::from_secs(5);
const IMAGE_KEY: &str = "afterhours";
const IMAGE_TEXT: &str = "Need for Speed (2015) on Afterhours";

/// What this PC's session is doing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Doing {
    /// No session: nothing is shown.
    Nothing,
    Preparing,
    Starting,
    /// In the game; `hosting` when others may join this PC's server.
    Playing {
        hosting: bool,
    },
    /// This PC's server runs for others, without the game.
    Hosting,
    Stopping,
}

impl Doing {
    /// Input is exclusively the canonical LOCAL `status --json` command.
    /// It checks process receipts itself, including a locally running relay.
    /// An action of `start` alone is not proof that a game is still running.
    fn local(result: &Result<cli::CliResult, String>) -> Self {
        let Ok(cli::CliResult::Ok { value }) = result else {
            return Self::Nothing;
        };
        let status = if value.get("session").is_some() {
            if value["version"] != 1 {
                return Self::Nothing;
            }
            &value["session"]
        } else {
            value
        };
        if !status["id"].is_string() {
            return Self::Nothing;
        }
        let serving = status["action"] == "serve";
        match status["state"].as_str() {
            Some("preparing") => Self::Preparing,
            Some("starting" | "activation") => Self::Starting,
            Some("stopping") => Self::Stopping,
            Some("ready") => {
                let playing = match status.get("game_running") {
                    Some(value) => value.as_bool() == Some(true),
                    None => status["game_pid"].as_u64().is_some_and(|pid| pid > 0),
                };
                if playing {
                    Self::Playing { hosting: serving }
                } else if serving {
                    Self::Hosting
                } else {
                    Self::Nothing
                }
            }
            _ => Self::Nothing,
        }
    }

    /// What Discord shows for it, counting up from `since`.
    fn shown(self, since: u64) -> Option<Activity> {
        let (details, state) = match self {
            Self::Nothing => return None,
            Self::Preparing => ("Getting the game ready", None),
            Self::Starting => ("Starting the game", None),
            Self::Playing { hosting: false } => ("Driving in Ventura Bay", Some("Playing solo")),
            Self::Playing { hosting: true } => {
                ("Driving in Ventura Bay", Some("Hosting for friends"))
            }
            Self::Hosting => ("Hosting a server", Some("For friends on Afterhours")),
            Self::Stopping => ("Ending the session", None),
        };
        let mut activity = Activity::new(details)
            .since(since)
            .large(IMAGE_KEY, IMAGE_TEXT);
        if let Some(state) = state {
            activity = activity.state(state);
        }
        Some(activity)
    }
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_secs())
        .unwrap_or_default()
}

/// Which data folder the session is read from; a change invalidates a read
/// that was under way.
struct Model {
    data_dir: Option<PathBuf>,
    epoch: u64,
}

/// One sampler for this game, reading the local session while the player
/// lets the game share, and telling the launcher what to show.
pub struct Presence {
    model: Arc<Mutex<Model>>,
}

impl Presence {
    pub fn start(handle: Handle, settings: &Settings) -> Self {
        let model = Arc::new(Mutex::new(Model {
            data_dir: settings.data_dir.clone(),
            epoch: 0,
        }));
        let sampler = Arc::clone(&model);
        tauri::async_runtime::spawn(async move { sample(sampler, handle).await });
        Self { model }
    }

    /// The settings changed: read the session from their data folder.
    pub fn configure(&self, settings: &Settings) {
        if let Ok(mut model) = self.model.lock()
            && model.data_dir != settings.data_dir
        {
            model.data_dir = settings.data_dir.clone();
            model.epoch = model.epoch.wrapping_add(1);
        }
    }
}

/// What is shown now and since when; a change of what the session does
/// starts the count again.
#[derive(Default)]
struct Shown {
    doing: Option<Doing>,
    since: u64,
}

impl Shown {
    fn next(&mut self, doing: Doing, now: u64) -> Option<Activity> {
        if self.doing != Some(doing) {
            self.doing = Some(doing);
            self.since = now;
        }
        doing.shown(self.since)
    }
}

async fn sample(model: Arc<Mutex<Model>>, handle: Handle) {
    let mut shown = Shown::default();
    loop {
        if !handle.shared() {
            // Not looked at, not reported: nothing runs while sharing is off.
            shown = Shown::default();
            handle.clear();
        } else if let Some((epoch, settings)) = model.lock().ok().map(|model| {
            (
                model.epoch,
                Settings {
                    data_dir: model.data_dir.clone(),
                    ..Settings::default()
                },
            )
        }) {
            // Never `session_status`: that command can read the selected REMOTE
            // server. This local read has a 10 s deadline and 1 MiB output bound.
            let result = tauri::async_runtime::spawn_blocking(move || cli::status(&settings)).await;
            let doing = result.map_or(Doing::Nothing, |result| Doing::local(&result));
            let current = model.lock().is_ok_and(|model| model.epoch == epoch);
            if current {
                match shown.next(doing, now()) {
                    Some(activity) => {
                        let _ = handle.show(activity);
                    }
                    None => handle.clear(),
                }
            }
        }
        tokio::time::sleep(POLL).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn status(state: &str, game: bool, action: &str) -> Result<cli::CliResult, String> {
        Ok(cli::CliResult::Ok {
            value: json!({"version":1,"session":{
            "id":"private-session", "state":state, "game_running":game, "action":action,
            "message":"private user path and address", "utc":"not a start time"}}),
        })
    }

    #[test]
    fn local_transitions_never_publish_report_fields_or_guess_gameplay() {
        assert_eq!(
            Doing::local(&status("ready", true, "start")),
            Doing::Playing { hosting: false }
        );
        assert_eq!(
            Doing::local(&status("ready", true, "serve")),
            Doing::Playing { hosting: true }
        );
        for action in ["serve", "start"] {
            for state in ["finished", "failed", "interrupted", "future"] {
                assert_eq!(Doing::local(&status(state, true, action)), Doing::Nothing);
            }
        }
        assert_eq!(
            Doing::local(&status("ready", false, "serve")),
            Doing::Hosting
        );
        assert_eq!(
            Doing::local(&status("ready", false, "start")),
            Doing::Nothing
        );
        assert_eq!(Doing::local(&Err("private error".into())), Doing::Nothing);
        for (state, expected) in [
            ("preparing", Doing::Preparing),
            ("starting", Doing::Starting),
            ("activation", Doing::Starting),
            ("stopping", Doing::Stopping),
        ] {
            assert_eq!(Doing::local(&status(state, false, "start")), expected);
        }
    }

    #[test]
    fn legacy_pid_is_only_used_when_the_explicit_flag_is_absent() {
        let mut value = json!({"id":"legacy","state":"ready","game_pid":123});
        assert_eq!(
            Doing::local(&Ok(cli::CliResult::Ok {
                value: value.clone()
            })),
            Doing::Playing { hosting: false }
        );
        value["game_running"] = json!(false);
        assert_eq!(
            Doing::local(&Ok(cli::CliResult::Ok { value })),
            Doing::Nothing
        );
    }

    #[test]
    fn everything_shown_is_constant_text_discord_takes() {
        let since = now() - 10;
        for doing in [
            Doing::Preparing,
            Doing::Starting,
            Doing::Playing { hosting: false },
            Doing::Playing { hosting: true },
            Doing::Hosting,
            Doing::Stopping,
        ] {
            let activity = doing.shown(since).unwrap();
            assert_eq!(activity.check(), Ok(()), "{doing:?}");
            assert_eq!(activity.since, Some(since));
            let text = serde_json::to_string(&activity).unwrap();
            assert!(!text.contains("private"), "{text}");
        }
        assert_eq!(Doing::Nothing.shown(since), None);
        assert_eq!(
            Doing::Playing { hosting: true }.shown(since),
            Some(
                Activity::new("Driving in Ventura Bay")
                    .state("Hosting for friends")
                    .since(since)
                    .large("afterhours", IMAGE_TEXT)
            )
        );
    }

    #[test]
    fn the_count_starts_again_only_when_the_session_does_something_else() {
        let mut shown = Shown::default();
        let first = shown.next(Doing::Playing { hosting: false }, 1_800_000_000);
        assert_eq!(first.unwrap().since, Some(1_800_000_000));
        let same = shown.next(Doing::Playing { hosting: false }, 1_800_000_060);
        assert_eq!(same.unwrap().since, Some(1_800_000_000));
        let hosting = shown.next(Doing::Hosting, 1_800_000_090);
        assert_eq!(hosting.unwrap().since, Some(1_800_000_090));
        assert_eq!(shown.next(Doing::Nothing, 1_800_000_100), None);
    }
}
