// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! What the launcher remembers between runs, in one JSON file in the app's
//! config directory: its own settings at the top (how updates are handled,
//! how often it has been opened) and each game's settings under
//! `games.<id>`, which only that game's backend reads and writes. A missing
//! or damaged file yields defaults.
//!
//! Before games had modules the file held one game's settings at the top,
//! beside the launcher's. Such a file is read as it is: what the launcher
//! does not know at the top is kept, and the game that was the only one then
//! takes it as its settings ([`Store::game`] with `legacy`). The next save
//! writes that game's settings under its id and the top is the launcher's
//! alone from then on.

use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Map, Value};
use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager, Runtime, State};

/// The launcher's own settings: the top of `settings.json`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct LauncherSettings {
    pub updates: UpdateSettings,
    /// How many times the window has opened, for the occasional support
    /// line (src/lib/state/support.ts decides when).
    pub launches: u32,
    /// When the support line was last shown, UTC; `None` never.
    pub support_shown_utc: Option<String>,
    /// Whether the player lets the games show what they are doing on
    /// Discord (src/presence). Off by default.
    pub discord: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct UpdateSettings {
    pub mode: UpdateMode,
    /// A launcher version the user chose to skip in Ask mode.
    pub skipped_version: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UpdateMode {
    /// Check in the background and ask before installing.
    #[default]
    Ask,
    /// Check in the background and install when no session runs.
    Auto,
    /// Only check when asked to.
    Off,
}

/// The keys of [`LauncherSettings`] at the top of the file.
const LAUNCHER_KEYS: [&str; 4] = ["updates", "launches", "support_shown_utc", "discord"];
const GAMES_KEY: &str = "games";

/// A preview installation has its own Tauri identifier and never updates
/// itself; each game keeps the rest of a preview apart (its own data).
pub const PREVIEW_IDENTIFIER: &str = "crew.afterhours.launcher.prologue-preview";

/// `settings.json` as it is held: the launcher's settings, each game's
/// slice, and whatever else an older file kept at the top.
#[derive(Debug, Clone, Default, PartialEq)]
struct Document {
    launcher: LauncherSettings,
    games: BTreeMap<String, Value>,
    /// Top-level keys the launcher does not know: one game's settings, from
    /// a file written before games had modules.
    legacy: Map<String, Value>,
    /// The game that took `legacy` as its settings; its next save drops it.
    legacy_owner: Option<String>,
}

impl Document {
    fn parse(bytes: &[u8]) -> Document {
        let Ok(Value::Object(mut top)) = serde_json::from_slice::<Value>(bytes) else {
            crate::diagnostics::stage("settings.defaults", "invalid document");
            return Document::default();
        };
        let games = match top.remove(GAMES_KEY) {
            Some(Value::Object(games)) => games.into_iter().collect(),
            None => BTreeMap::new(),
            Some(_) => {
                crate::diagnostics::stage("settings.defaults", "invalid games section");
                BTreeMap::new()
            }
        };
        let mut own = Map::new();
        for key in LAUNCHER_KEYS {
            if let Some(value) = top.remove(key) {
                own.insert(key.to_owned(), value);
            }
        }
        Document {
            launcher: decode(Value::Object(own), "launcher"),
            games,
            legacy: top,
            legacy_owner: None,
        }
    }

    fn to_value(&self) -> Result<Value, String> {
        let Value::Object(mut top) =
            serde_json::to_value(&self.launcher).map_err(|e| e.to_string())?
        else {
            return Err("the launcher's settings are not an object".into());
        };
        // Until a game has taken them, an older file's keys stay where they were.
        for (key, value) in &self.legacy {
            top.entry(key.clone()).or_insert_with(|| value.clone());
        }
        top.insert(
            GAMES_KEY.to_owned(),
            Value::Object(self.games.clone().into_iter().collect()),
        );
        Ok(Value::Object(top))
    }
}

/// The settings file and its contents, shared by the launcher and every
/// game's backend. One lock, one writer.
pub struct Store {
    path: PathBuf,
    /// The launcher never updates itself in a preview installation.
    preview: bool,
    document: Mutex<Document>,
}

fn decode<T: DeserializeOwned + Default>(value: Value, section: &str) -> T {
    serde_json::from_value(value).unwrap_or_else(|_| {
        crate::diagnostics::stage("settings.defaults", section);
        T::default()
    })
}

impl Store {
    /// Read `path`; a missing or unreadable file yields defaults.
    pub fn open(path: PathBuf, identifier: &str) -> Store {
        let document = std::fs::read(&path)
            .map(|bytes| Document::parse(&bytes))
            .unwrap_or_else(|err| {
                if err.kind() != std::io::ErrorKind::NotFound {
                    crate::diagnostics::stage(
                        "settings.defaults",
                        &format!("read failed: {:?}", err.kind()),
                    );
                }
                Document::default()
            });
        Store {
            path,
            preview: identifier == PREVIEW_IDENTIFIER,
            document: Mutex::new(document),
        }
    }

    fn for_distribution(&self, mut settings: LauncherSettings) -> LauncherSettings {
        if self.preview {
            settings.updates.mode = UpdateMode::Off;
        }
        settings
    }

    /// The launcher's own settings.
    pub fn launcher(&self) -> LauncherSettings {
        let stored = self
            .document
            .lock()
            .map(|document| document.launcher.clone())
            .unwrap_or_default();
        self.for_distribution(stored)
    }

    pub fn save_launcher(&self, settings: LauncherSettings) -> Result<LauncherSettings, String> {
        let settings = self.for_distribution(settings);
        let mut document = self
            .document
            .lock()
            .map_err(|_| "settings state poisoned")?;
        let mut next = document.clone();
        next.launcher = settings.clone();
        write(&self.path, &next.to_value()?)
            .inspect_err(|_| crate::diagnostics::stage("settings.writefailed", "save"))?;
        *document = next;
        Ok(settings)
    }

    /// The settings of game `id`: its own slice. With `legacy`, a game that
    /// was the launcher's only one before games had modules also takes what
    /// an older file kept at the top, when it has no slice yet. Anything
    /// unreadable yields the game's defaults.
    pub fn game<T: DeserializeOwned + Default>(&self, id: &str, legacy: bool) -> T {
        let Ok(mut document) = self.document.lock() else {
            return T::default();
        };
        if let Some(slice) = document.games.get(id) {
            return decode(slice.clone(), id);
        }
        if legacy && !document.legacy.is_empty() && document.legacy_owner.is_none() {
            document.legacy_owner = Some(id.to_owned());
            return decode(Value::Object(document.legacy.clone()), id);
        }
        T::default()
    }

    /// Save game `id`'s settings under `games.<id>`.
    pub fn save_game<T: Serialize>(&self, id: &str, settings: &T) -> Result<(), String> {
        let slice = serde_json::to_value(settings).map_err(|e| e.to_string())?;
        let mut document = self
            .document
            .lock()
            .map_err(|_| "settings state poisoned")?;
        let mut next = document.clone();
        next.games.insert(id.to_owned(), slice);
        // The game that read the older file's top now has its own slice.
        if next.legacy_owner.as_deref() == Some(id) {
            next.legacy.clear();
            next.legacy_owner = None;
        }
        write(&self.path, &next.to_value()?)
            .inspect_err(|_| crate::diagnostics::stage("settings.writefailed", "save"))?;
        *document = next;
        Ok(())
    }
}

fn write(path: &Path, value: &Value) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let temporary = path.with_extension("json.tmp");
    let bytes = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
    std::fs::write(&temporary, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&temporary, path).map_err(|e| e.to_string())
}

/// The settings store, opened the first time it is asked for: a game's
/// backend may need it before the launcher's own set-up has run.
pub fn store<R: Runtime>(app: &AppHandle<R>) -> Result<State<'_, Store>, String> {
    if app.try_state::<Store>().is_none() {
        let dir = app
            .path()
            .app_config_dir()
            .map_err(|e| format!("no config directory: {e}"))?;
        app.manage(Store::open(
            dir.join("settings.json"),
            &app.config().identifier,
        ));
    }
    Ok(app.state::<Store>())
}

// Commands share one name space across the launcher and its games' backends,
// so the launcher's own say whose they are.
#[tauri::command]
pub fn launcher_settings(app: AppHandle) -> Result<LauncherSettings, String> {
    Ok(store(&app)?.launcher())
}

#[tauri::command]
pub fn save_launcher_settings(
    app: AppHandle,
    settings: LauncherSettings,
) -> Result<LauncherSettings, String> {
    let saved = store(&app)?.save_launcher(settings)?;
    crate::presence::presences(&app).consent(saved.discord);
    Ok(saved)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// A game's settings, as a game's backend would define them.
    #[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
    #[serde(default)]
    struct Racer {
        game_dir: Option<String>,
        first_run_done: bool,
    }

    fn scratch(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("afterhours-settings-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir.join("nested").join("settings.json")
    }

    fn on_disk(path: &Path) -> Value {
        serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap()
    }

    #[test]
    fn the_launchers_settings_round_trip_and_tolerate_missing_or_broken_files() {
        let path = scratch("round-trip");
        let store = Store::open(path.clone(), "crew.afterhours.launcher");
        assert_eq!(store.launcher(), LauncherSettings::default());
        let settings = LauncherSettings {
            updates: UpdateSettings {
                mode: UpdateMode::Auto,
                skipped_version: Some("0.2.0".into()),
            },
            launches: 12,
            support_shown_utc: Some("2026-10-23T08:00:00Z".into()),
            discord: true,
        };
        assert_eq!(store.save_launcher(settings.clone()).unwrap(), settings);
        let reopened = Store::open(path.clone(), "crew.afterhours.launcher");
        assert_eq!(reopened.launcher(), settings);
        // Files from before the support line count from zero.
        std::fs::write(&path, br#"{"updates": {"mode": "off"}}"#).unwrap();
        let older = Store::open(path.clone(), "crew.afterhours.launcher").launcher();
        assert_eq!(older.updates.mode, UpdateMode::Off);
        assert_eq!(older.launches, 0);
        assert_eq!(older.support_shown_utc, None);
        std::fs::write(&path, b"{ not json").unwrap();
        assert_eq!(
            Store::open(path.clone(), "crew.afterhours.launcher").launcher(),
            LauncherSettings::default()
        );
        std::fs::remove_dir_all(path.parent().unwrap().parent().unwrap()).unwrap();
    }

    #[test]
    fn ask_is_the_default_mode_and_modes_are_lowercase() {
        let parsed: LauncherSettings = serde_json::from_str(r#"{"launches":3}"#).unwrap();
        assert_eq!(parsed.updates.mode, UpdateMode::Ask);
        let json = serde_json::to_value(UpdateSettings::default()).unwrap();
        assert_eq!(json["mode"], "ask");
        let off: UpdateSettings = serde_json::from_str(r#"{"mode":"off"}"#).unwrap();
        assert_eq!(off.mode, UpdateMode::Off);
    }

    #[test]
    fn each_game_keeps_its_own_slice_and_none_touches_anothers() {
        let path = scratch("slices");
        let store = Store::open(path.clone(), "crew.afterhours.launcher");
        assert_eq!(store.game::<Racer>("racer", false), Racer::default());
        let racer = Racer {
            game_dir: Some("F:\\Games\\Racer".into()),
            first_run_done: true,
        };
        store.save_game("racer", &racer).unwrap();
        store
            .save_game("kart", &json!({"track": "Bay", "first_run_done": false}))
            .unwrap();
        store
            .save_launcher(LauncherSettings {
                launches: 4,
                ..LauncherSettings::default()
            })
            .unwrap();
        let reopened = Store::open(path.clone(), "crew.afterhours.launcher");
        assert_eq!(reopened.game::<Racer>("racer", false), racer);
        assert_eq!(reopened.launcher().launches, 4);
        assert_eq!(
            on_disk(&path),
            json!({
                "updates": {"mode": "ask", "skipped_version": null},
                "launches": 4,
                "support_shown_utc": null,
                "discord": false,
                "games": {
                    "racer": {"game_dir": "F:\\Games\\Racer", "first_run_done": true},
                    "kart": {"track": "Bay", "first_run_done": false},
                },
            })
        );
        // A slice that is not what the game expects yields its defaults.
        std::fs::write(&path, br#"{"games": {"racer": "nonsense"}}"#).unwrap();
        let broken = Store::open(path.clone(), "crew.afterhours.launcher");
        assert_eq!(broken.game::<Racer>("racer", false), Racer::default());
        std::fs::remove_dir_all(path.parent().unwrap().parent().unwrap()).unwrap();
    }

    #[test]
    fn a_file_from_before_game_modules_becomes_its_games_slice_on_the_next_save() {
        let path = scratch("legacy");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let old = json!({
            "game_dir": "F:\\Games\\Racer",
            "first_run_done": true,
            "player_name": "Driver_01",
            "updates": {"mode": "auto", "skipped_version": "0.2.0"},
            "launches": 12,
        });
        std::fs::write(&path, serde_json::to_vec(&old).unwrap()).unwrap();
        let store = Store::open(path.clone(), "crew.afterhours.launcher");

        // The launcher reads its own keys; a game that did not exist then gets nothing.
        assert_eq!(store.launcher().updates.mode, UpdateMode::Auto);
        assert_eq!(store.launcher().launches, 12);
        assert_eq!(store.game::<Racer>("kart", false), Racer::default());
        // The game that was the only one takes the rest, and only once.
        let racer: Racer = store.game("racer", true);
        assert_eq!(
            racer,
            Racer {
                game_dir: Some("F:\\Games\\Racer".into()),
                first_run_done: true,
            }
        );
        assert_eq!(store.game::<Racer>("boat", true), Racer::default());

        // Saving the launcher's settings alone loses nothing of the older file.
        store.save_launcher(store.launcher()).unwrap();
        assert_eq!(on_disk(&path)["player_name"], "Driver_01");
        assert_eq!(on_disk(&path)["game_dir"], "F:\\Games\\Racer");
        // Nor does another game's save.
        store.save_game("kart", &json!({"track": "Bay"})).unwrap();
        assert_eq!(on_disk(&path)["first_run_done"], true);

        // The game's own save moves it under its id; the top is the launcher's.
        store.save_game("racer", &racer).unwrap();
        assert_eq!(
            on_disk(&path),
            json!({
                "updates": {"mode": "auto", "skipped_version": "0.2.0"},
                "launches": 12,
                "support_shown_utc": null,
                "discord": false,
                "games": {
                    "racer": {"game_dir": "F:\\Games\\Racer", "first_run_done": true},
                    "kart": {"track": "Bay"},
                },
            })
        );
        let reopened = Store::open(path.clone(), "crew.afterhours.launcher");
        assert_eq!(reopened.game::<Racer>("racer", true), racer);
        std::fs::remove_dir_all(path.parent().unwrap().parent().unwrap()).unwrap();
    }

    #[test]
    fn a_preview_installation_never_updates_itself() {
        let path = scratch("preview");
        let preview = Store::open(path.clone(), PREVIEW_IDENTIFIER);
        assert_eq!(preview.launcher().updates.mode, UpdateMode::Off);
        let saved = preview
            .save_launcher(LauncherSettings {
                updates: UpdateSettings {
                    mode: UpdateMode::Auto,
                    skipped_version: None,
                },
                ..LauncherSettings::default()
            })
            .unwrap();
        assert_eq!(saved.updates.mode, UpdateMode::Off);
        let normal = Store::open(scratch("preview-normal"), "crew.afterhours.launcher");
        assert_eq!(normal.launcher(), LauncherSettings::default());
        std::fs::remove_dir_all(path.parent().unwrap().parent().unwrap()).unwrap();
    }
}
