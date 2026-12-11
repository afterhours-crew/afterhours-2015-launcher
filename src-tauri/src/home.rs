// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! The launcher's one folder for what it keeps (docs/GAME-MODULES.md):
//! its settings and window state, each game's files under `games/<id>/`,
//! components' downloads and the webview's own data.
//!
//! `app > appDirectoriesOverride` in tauri.conf.json makes Tauri's config,
//! data and local data folders all this one, so everything that asks Tauri
//! for a folder gets it. Launchers before it kept config in the roaming
//! profile and data in the local one, each named after the identifier;
//! [`move_in`] brings what they left into this folder before the window
//! starts.

use std::path::{Path, PathBuf};
use tauri::utils::config::AppDirectoriesOverride;

/// The variable `appDirectoriesOverride` starts with: the local data folder.
const LOCAL_DATA: &str = "$LOCALDATA";

/// The launcher's folder as `config` names it: `$LOCALDATA/<name>`, in the
/// user's local data folder. `None` when the config names none, or names it
/// some other way.
pub fn dir(config: &tauri::Config) -> Option<PathBuf> {
    let Some(AppDirectoriesOverride::Root(root)) = &config.app.app_directories_override else {
        return None;
    };
    let name = root.strip_prefix(LOCAL_DATA).ok()?;
    if name.as_os_str().is_empty() {
        return None;
    }
    Some(dirs::data_local_dir()?.join(name))
}

/// Where launchers before the one folder kept things, for `identifier`:
/// Tauri's own config and local data folders, which may be one.
pub fn earlier(identifier: &str) -> Vec<PathBuf> {
    let mut found = Vec::new();
    for base in [dirs::config_dir(), dirs::data_local_dir()]
        .into_iter()
        .flatten()
    {
        let dir = base.join(identifier);
        if !found.contains(&dir) {
            found.push(dir);
        }
    }
    found
}

/// Move everything in `old` into `home`, folder by folder, and remove `old`
/// once it is empty. What `home` already has is kept: an old file of the
/// same name stays where it was. What cannot be moved stays where it was
/// too, and is named in the result. Nothing is ever deleted that was not
/// moved first.
pub fn move_in(home: &Path, old: &Path) -> Vec<String> {
    let mut problems = Vec::new();
    if old == home || !old.is_dir() {
        return problems;
    }
    if let Err(e) = std::fs::create_dir_all(home) {
        problems.push(format!("{}: {e}", home.display()));
        return problems;
    }
    for entry in read(old, &mut problems) {
        merge(
            &entry,
            &home.join(entry.file_name().unwrap_or_default()),
            &mut problems,
        );
    }
    // Only when nothing is left in it.
    let _ = std::fs::remove_dir(old);
    problems
}

fn read(dir: &Path, problems: &mut Vec<String>) -> Vec<PathBuf> {
    match std::fs::read_dir(dir) {
        Ok(entries) => entries.flatten().map(|entry| entry.path()).collect(),
        Err(e) => {
            problems.push(format!("{}: {e}", dir.display()));
            Vec::new()
        }
    }
}

fn merge(from: &Path, to: &Path, problems: &mut Vec<String>) {
    let Ok(kind) = std::fs::symlink_metadata(from) else {
        return;
    };
    if std::fs::symlink_metadata(to).is_err() {
        if std::fs::rename(from, to).is_ok() {
            return;
        }
        // Another volume: a file is copied, then the old one removed.
        if kind.is_file() && std::fs::copy(from, to).is_ok() {
            if std::fs::remove_file(from).is_err() {
                problems.push(format!("{}: copied, but the old one stays", from.display()));
            }
            return;
        }
        if !kind.is_dir() || std::fs::create_dir(to).is_err() {
            problems.push(format!("{}: could not be moved", from.display()));
            return;
        }
    }
    if kind.is_dir() && to.is_dir() {
        for entry in read(from, problems) {
            merge(
                &entry,
                &to.join(entry.file_name().unwrap_or_default()),
                problems,
            );
        }
        let _ = std::fs::remove_dir(from);
    }
    // A file both have: the one in the launcher's folder is kept.
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("afterhours-home-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn put(path: &Path, text: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    fn text(path: &Path) -> String {
        std::fs::read_to_string(path).unwrap()
    }

    #[test]
    fn the_config_names_one_folder_in_the_local_data_folder() {
        let config: tauri::Config =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let home = dir(&config).unwrap();
        assert_eq!(
            home,
            dirs::data_local_dir().unwrap().join("Afterhours Launcher")
        );
        assert!(!earlier(&config.identifier).contains(&home));

        let other = |value: serde_json::Value| {
            let mut config = config.clone();
            config.app.app_directories_override = serde_json::from_value(value).unwrap();
            dir(&config)
        };
        assert_eq!(other(serde_json::json!("$CONFIG/Afterhours")), None);
        assert_eq!(other(serde_json::json!("$LOCALDATA")), None);
        assert_eq!(other(serde_json::json!({"config": "$LOCALDATA/x"})), None);
        assert_eq!(other(serde_json::Value::Null), None);
    }

    #[test]
    fn an_earlier_launchers_folders_move_into_the_one_folder() {
        let root = scratch("move");
        let (config, local, home) = (root.join("Roaming"), root.join("Local"), root.join("Home"));
        put(&config.join("settings.json"), "settings");
        put(&config.join("window.json"), "window");
        put(&config.join("games/racer/servers.json"), "paired");
        put(&config.join("games/racer/servers/this-pc.log"), "log");
        put(&local.join("games/racer/server/active.json"), "active");
        put(
            &local.join("games/racer/server/v0.5.1/Server.exe"),
            "program",
        );
        put(
            &local.join("EBWebView/Default/Local Storage/x"),
            "sound off",
        );

        assert!(move_in(&home, &config).is_empty());
        assert!(move_in(&home, &local).is_empty());

        for (path, expected) in [
            ("settings.json", "settings"),
            ("window.json", "window"),
            ("games/racer/servers.json", "paired"),
            ("games/racer/servers/this-pc.log", "log"),
            ("games/racer/server/active.json", "active"),
            ("games/racer/server/v0.5.1/Server.exe", "program"),
            ("EBWebView/Default/Local Storage/x", "sound off"),
        ] {
            assert_eq!(text(&home.join(path)), expected, "{path}");
        }
        assert!(
            !config.exists() && !local.exists(),
            "the old folders are gone"
        );

        // Again, with nothing left to move: nothing changes.
        assert!(move_in(&home, &config).is_empty());
        assert_eq!(text(&home.join("settings.json")), "settings");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn what_the_one_folder_has_is_kept_and_the_old_copy_left() {
        let root = scratch("keep");
        let (old, home) = (root.join("old"), root.join("home"));
        put(&old.join("settings.json"), "old");
        put(&old.join("games/racer/servers.json"), "old list");
        put(&old.join("games/racer/notes.txt"), "moved");
        put(&home.join("settings.json"), "new");
        put(&home.join("games/racer/servers.json"), "new list");

        assert!(move_in(&home, &old).is_empty());
        assert_eq!(text(&home.join("settings.json")), "new");
        assert_eq!(text(&home.join("games/racer/servers.json")), "new list");
        assert_eq!(text(&home.join("games/racer/notes.txt")), "moved");
        // Nothing of the old one is lost: what was not moved is still there.
        assert_eq!(text(&old.join("settings.json")), "old");
        assert_eq!(text(&old.join("games/racer/servers.json")), "old list");
        assert!(!old.join("games/racer/notes.txt").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn no_earlier_folder_or_the_same_folder_is_nothing_to_do() {
        let root = scratch("none");
        let home = root.join("home");
        assert!(move_in(&home, &root.join("missing")).is_empty());
        assert!(!home.exists());
        put(&home.join("settings.json"), "kept");
        assert!(move_in(&home, &home).is_empty());
        assert_eq!(text(&home.join("settings.json")), "kept");
        std::fs::remove_dir_all(root).unwrap();
    }
}
