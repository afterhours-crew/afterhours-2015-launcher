// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! Each game's Discord presence (docs/GAME-MODULES.md). The launcher has
//! none of its own: a game says what it is doing, and only while the player
//! has let that game share it.
//!
//! Each game shows as its own Discord application (`discord` in
//! `games/games.json`), so Discord names the game, and has its own helper
//! process with its own connection: two games running at once show two
//! activities and never replace each other's. A game reaches only its own
//! through its [`Handle`].
//!
//! Presence only: no authentication, subscriptions, remote HTTP or game
//! control. https://docs.discord.com/developers/topics/rpc (accessed
//! 2026-10-30). Never log incoming Discord frames.

mod helper;
mod worker;
pub use helper::entry;

use crate::pin;
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, HashMap},
    sync::{Arc, Mutex, OnceLock, mpsc},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager, Runtime};
use tokio::sync::watch;

/// What a game shows on Discord, under the game's name. Discord's own
/// limits apply ([`Activity::check`]).
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Activity {
    /// The first line: what the player is doing.
    pub details: String,
    /// The second line, when there is one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub state: Option<String>,
    /// When it began, in seconds since 1970: Discord counts up from it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub since: Option<u64>,
    /// A picture uploaded to the game's Discord application, by its key,
    /// and the text shown over it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub large_image: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub large_text: Option<String>,
    /// The small picture in the corner of the large one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub small_image: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub small_text: Option<String>,
}

/// Discord's bounds on a line of text, in characters.
const TEXT: std::ops::RangeInclusive<usize> = 2..=128;
/// 2020-01-01: no earlier start is a real one.
const EARLIEST: u64 = 1_577_836_800;

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_secs())
        .unwrap_or_default()
}

fn is_image_key(key: &str) -> bool {
    (1..=32).contains(&key.len())
        && key
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"_-".contains(&b))
}

impl Activity {
    pub fn new(details: impl Into<String>) -> Self {
        Self {
            details: details.into(),
            ..Self::default()
        }
    }

    pub fn state(mut self, state: impl Into<String>) -> Self {
        self.state = Some(state.into());
        self
    }

    pub fn since(mut self, unix_seconds: u64) -> Self {
        self.since = Some(unix_seconds);
        self
    }

    pub fn large(mut self, key: impl Into<String>, text: impl Into<String>) -> Self {
        self.large_image = Some(key.into());
        self.large_text = Some(text.into());
        self
    }

    pub fn small(mut self, key: impl Into<String>, text: impl Into<String>) -> Self {
        self.small_image = Some(key.into());
        self.small_text = Some(text.into());
        self
    }

    /// Whether Discord takes it: each line 2 to 128 characters, pictures by
    /// the key they were uploaded under, a start that is not in the future.
    pub fn check(&self) -> Result<(), String> {
        let texts = [
            ("details", Some(&self.details)),
            ("state", self.state.as_ref()),
            ("large_text", self.large_text.as_ref()),
            ("small_text", self.small_text.as_ref()),
        ];
        for (name, text) in texts {
            if let Some(text) = text {
                let length = text.chars().count();
                if !TEXT.contains(&length) || text.trim() != text || text.contains(char::is_control)
                {
                    return Err(format!(
                        "A presence's {name} is 2 to 128 characters, without spaces at its ends or control characters."
                    ));
                }
            }
        }
        for (name, key) in [
            ("large_image", &self.large_image),
            ("small_image", &self.small_image),
        ] {
            if key.as_deref().is_some_and(|key| !is_image_key(key)) {
                return Err(format!(
                    "A presence's {name} is the key of a picture of the game's Discord application."
                ));
            }
        }
        if self
            .since
            .is_some_and(|since| since < EARLIEST || since > now() + 60)
        {
            return Err("A presence's start is not in the future.".into());
        }
        Ok(())
    }

    fn payload(&self) -> discord_presence::models::Activity {
        use discord_presence::models::ActivityType;
        let mut activity = discord_presence::models::Activity::new()
            .activity_type(ActivityType::Playing)
            .details(&self.details);
        if let Some(state) = &self.state {
            activity = activity.state(state);
        }
        if let Some(since) = self.since {
            activity = activity.timestamps(|t| t.start(since));
        }
        if self.large_image.is_some() || self.small_image.is_some() {
            activity = activity.assets(|mut assets| {
                if let Some(key) = &self.large_image {
                    assets = assets.large_image(key);
                }
                if let Some(text) = &self.large_text {
                    assets = assets.large_text(text);
                }
                if let Some(key) = &self.small_image {
                    assets = assets.small_image(key);
                }
                if let Some(text) = &self.small_text {
                    assets = assets.small_text(text);
                }
                assets
            });
        }
        activity
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum Desired {
    Off,
    Show(Activity),
    Shutdown,
}

/// Each game's Discord application, from the game list. A game without one
/// shows nothing.
fn applications() -> &'static HashMap<String, u64> {
    static LISTED: OnceLock<HashMap<String, u64>> = OnceLock::new();
    LISTED.get_or_init(|| {
        pin::Games::parse(include_str!("../../../games/games.json"))
            .map(|games| {
                games
                    .games
                    .into_iter()
                    .filter_map(|game| Some((game.id, game.discord?.parse().ok()?)))
                    .collect()
            })
            .unwrap_or_default()
    })
}

/// What each game asked for and whether the player lets it share: the
/// decision of what each game's helper shows, apart from the helpers.
#[derive(Default)]
struct Board {
    games: BTreeMap<String, (bool, Option<Activity>)>,
}

impl Board {
    fn desired(&self, game: &str) -> Desired {
        match self.games.get(game) {
            Some((true, Some(activity))) => Desired::Show(activity.clone()),
            _ => Desired::Off,
        }
    }

    fn consent(&mut self, game: &str, shared: bool) {
        self.games.entry(game.to_owned()).or_default().0 = shared;
    }

    fn set(&mut self, game: &str, activity: Option<Activity>) {
        self.games.entry(game.to_owned()).or_default().1 = activity;
    }

    fn shared(&self, game: &str) -> bool {
        self.games.get(game).is_some_and(|(shared, _)| *shared)
    }
}

struct Helper {
    desired: watch::Sender<Desired>,
    stopped: mpsc::Receiver<()>,
}

/// The games' presences: one helper per game that has shown something.
#[derive(Default)]
pub struct Presences {
    board: Mutex<Board>,
    helpers: Mutex<HashMap<String, Helper>>,
    shut: std::sync::atomic::AtomicBool,
}

impl Presences {
    /// Tell `game`'s helper what to show now, starting it the first time
    /// there is something to show. Off never starts one: Discord is not
    /// looked for until a game may share and has something to.
    fn publish(&self, game: &str) {
        if self.shut.load(std::sync::atomic::Ordering::SeqCst) {
            return;
        }
        let Some(&application) = applications().get(game) else {
            return;
        };
        let desired = match self.board.lock() {
            Ok(board) => board.desired(game),
            Err(_) => return,
        };
        let Ok(mut helpers) = self.helpers.lock() else {
            return;
        };
        if let Some(helper) = helpers.get(game) {
            helper.desired.send_if_modified(|current| {
                let changed = *current != desired;
                *current = desired;
                changed
            });
            return;
        }
        if desired == Desired::Off {
            return;
        }
        let (sender, receiver) = watch::channel(desired);
        let (done, stopped) = mpsc::channel();
        tauri::async_runtime::spawn(async move {
            worker::run(receiver, application).await;
            let _ = done.send(());
        });
        helpers.insert(
            game.to_owned(),
            Helper {
                desired: sender,
                stopped,
            },
        );
    }

    /// Which games the player lets share, by game id; any not named may not.
    pub fn consent(&self, shared: &BTreeMap<String, bool>) {
        let games: Vec<String> = applications().keys().cloned().collect();
        if let Ok(mut board) = self.board.lock() {
            for game in &games {
                board.consent(game, shared.get(game).copied().unwrap_or(false));
            }
        }
        for game in &games {
            self.publish(game);
        }
    }

    /// Clear every game's presence, as the launcher exits. Bounded: a helper
    /// that does not answer is left to the end of its process, which clears
    /// its activity with it.
    pub fn shutdown(&self) {
        self.shut.store(true, std::sync::atomic::Ordering::SeqCst);
        let Ok(helpers) = self.helpers.lock() else {
            return;
        };
        for helper in helpers.values() {
            helper.desired.send_replace(Desired::Shutdown);
        }
        let deadline = std::time::Instant::now() + Duration::from_secs(1);
        for helper in helpers.values() {
            let left = deadline.saturating_duration_since(std::time::Instant::now());
            let _ = helper.stopped.recv_timeout(left);
        }
    }
}

/// One game's presence: all a game can reach.
#[derive(Clone)]
pub struct Handle {
    game: &'static str,
    presences: Arc<Presences>,
}

impl Handle {
    /// Show `activity` under this game's name, while the player lets the
    /// game share. Refused when Discord would not take it.
    pub fn show(&self, activity: Activity) -> Result<(), String> {
        activity.check()?;
        self.set(Some(activity));
        Ok(())
    }

    /// Show nothing for this game.
    pub fn clear(&self) {
        self.set(None);
    }

    /// Whether the player lets this game share, so it need not work out
    /// what it is doing when it may not.
    pub fn shared(&self) -> bool {
        self.presences
            .board
            .lock()
            .is_ok_and(|board| board.shared(self.game))
    }

    fn set(&self, activity: Option<Activity>) {
        if let Ok(mut board) = self.presences.board.lock() {
            board.set(self.game, activity);
        }
        self.presences.publish(self.game);
    }
}

/// The presences of every game, kept with the application.
pub fn presences<R: Runtime>(app: &AppHandle<R>) -> Arc<Presences> {
    if app.try_state::<Arc<Presences>>().is_none() {
        let presences = Arc::new(Presences::default());
        if let Ok(store) = crate::settings::store(app) {
            presences.consent(&store.launcher().discord);
        }
        app.manage(presences);
    }
    app.state::<Arc<Presences>>().inner().clone()
}

/// Game `game`'s presence, for its backend.
pub fn handle<R: Runtime>(app: &AppHandle<R>, game: &'static str) -> Handle {
    Handle {
        game,
        presences: presences(app),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_presence_is_what_discord_takes() {
        let good = Activity::new("Racing in Ventura Bay")
            .state("With a mod pack")
            .since(now() - 30)
            .large("afterhours", "Need for Speed")
            .small("host", "Hosting");
        assert_eq!(good.check(), Ok(()));
        for bad in [
            Activity::new("x"),
            Activity::new("y".repeat(129)),
            Activity::new(" Racing"),
            Activity::new("Racing\nhome"),
            Activity::new("Racing").state(""),
            Activity::new("Racing").large("Big Picture", "Text"),
            Activity::new("Racing").small("https://example.org/a.png", "Text"),
            Activity::new("Racing").since(now() + 3600),
            Activity::new("Racing").since(12),
        ] {
            assert!(bad.check().is_err(), "{bad:?}");
        }
        // Characters, not bytes.
        assert_eq!(Activity::new("é".repeat(128)).check(), Ok(()));
    }

    #[test]
    fn the_payload_carries_only_what_was_given() {
        let payload = serde_json::to_value(
            Activity::new("Racing")
                .state("Solo")
                .since(1_800_000_000)
                .large("afterhours", "Need for Speed")
                .payload(),
        )
        .unwrap();
        assert_eq!(
            payload,
            serde_json::json!({
                "type": 0,
                "details": "Racing",
                "state": "Solo",
                "timestamps": {"start": 1_800_000_000},
                "assets": {"large_image": "afterhours", "large_text": "Need for Speed"},
            })
        );
        assert_eq!(
            serde_json::to_value(Activity::new("Racing").payload()).unwrap(),
            serde_json::json!({"type": 0, "details": "Racing"})
        );
    }

    #[test]
    fn games_never_show_each_others_presence() {
        let mut board = Board::default();
        board.consent("racer", true);
        board.consent("kart", true);
        board.set("racer", Some(Activity::new("Racing")));
        assert_eq!(
            board.desired("racer"),
            Desired::Show(Activity::new("Racing"))
        );
        assert_eq!(board.desired("kart"), Desired::Off);
        board.set("kart", Some(Activity::new("Karting")));
        board.set("racer", None);
        assert_eq!(board.desired("racer"), Desired::Off);
        assert_eq!(
            board.desired("kart"),
            Desired::Show(Activity::new("Karting"))
        );
    }

    #[test]
    fn a_game_shows_nothing_until_the_player_lets_it() {
        let mut board = Board::default();
        board.set("racer", Some(Activity::new("Racing")));
        assert_eq!(board.desired("racer"), Desired::Off);
        assert!(!board.shared("racer"));
        board.consent("racer", true);
        assert_eq!(
            board.desired("racer"),
            Desired::Show(Activity::new("Racing"))
        );
        board.consent("racer", false);
        assert_eq!(board.desired("racer"), Desired::Off);
        assert_eq!(board.desired("unknown"), Desired::Off);
    }

    #[test]
    fn each_listed_application_is_a_discord_id() {
        let games = pin::Games::parse(include_str!("../../../games/games.json")).unwrap();
        for game in games.games {
            if let Some(id) = &game.discord {
                assert_eq!(applications().get(&game.id), id.parse().ok().as_ref());
            }
        }
    }
}
