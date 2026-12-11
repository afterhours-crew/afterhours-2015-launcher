// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! What the launcher knows about its own build and this PC, for Settings →
//! About and the window's updater. Checking, downloading and installing
//! updates are `tauri-plugin-updater`'s; the decisions are pure functions in
//! `src/lib/state/updates.ts`, and what a game's server needs before an
//! update (no running session, a copy of the saves) is that game's backend's.

use serde::Serialize;
use std::path::Path;
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize)]
pub struct UpdaterInfo {
    pub endpoint: Option<String>,
    /// A public key is configured; builds without one cannot install updates.
    pub configured: bool,
    /// This copy runs from the no-install ZIP: it checks for updates but
    /// cannot install them, so it offers their download page instead.
    pub portable: bool,
}

/// Shipped next to the launcher in the no-install ZIP, never by the
/// installer. Its presence marks a copy that was not installed.
pub const PORTABLE_MARKER: &str = "portable.txt";

/// Whether the launcher in `launcher_dir` is a no-install copy.
pub fn is_portable(launcher_dir: Option<&Path>) -> bool {
    launcher_dir.is_some_and(|dir| dir.join(PORTABLE_MARKER).is_file())
}

#[derive(Debug, Clone, Serialize)]
pub struct AppInfo {
    pub launcher_version: String,
    pub updater: UpdaterInfo,
    pub debug_build: bool,
    /// The signed-in Windows user's name, so "Hide my user name" can take it
    /// out of copied paths and summaries.
    pub user_name: Option<String>,
}

/// The current user's name (`USERNAME` on Windows, `USER` elsewhere).
pub fn user_name() -> Option<String> {
    ["USERNAME", "USER"]
        .iter()
        .filter_map(|key| std::env::var(key).ok())
        .map(|name| name.trim().to_owned())
        .find(|name| !name.is_empty())
}

fn updater_info(app: &AppHandle) -> UpdaterInfo {
    let config = app.config().plugins.0.get("updater");
    let endpoint = config
        .and_then(|c| c["endpoints"][0].as_str())
        .map(str::to_owned);
    let configured = config
        .and_then(|c| c["pubkey"].as_str())
        .is_some_and(|key| !key.trim().is_empty());
    let launcher_dir = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf));
    UpdaterInfo {
        endpoint,
        configured,
        portable: is_portable(launcher_dir.as_deref()),
    }
}

#[tauri::command]
pub fn app_info(app: AppHandle) -> AppInfo {
    AppInfo {
        launcher_version: app.package_info().version.to_string(),
        updater: updater_info(&app),
        debug_build: cfg!(debug_assertions),
        user_name: user_name(),
    }
}

#[cfg(test)]
mod tests {
    const CONFIG: &str = include_str!("../tauri.conf.json");
    const WINDOWS: &str = include_str!("../tauri.windows.conf.json");

    fn config() -> serde_json::Value {
        serde_json::from_str(CONFIG).unwrap()
    }

    #[test]
    fn only_a_copy_with_the_marker_beside_it_is_a_no_install_copy() {
        let dir = std::env::temp_dir().join(format!("ah-portable-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert!(!super::is_portable(Some(&dir)), "installed: no marker");
        assert!(!super::is_portable(None));
        std::fs::create_dir_all(dir.join(super::PORTABLE_MARKER)).unwrap();
        assert!(
            !super::is_portable(Some(&dir)),
            "a folder is not the marker"
        );
        std::fs::remove_dir(dir.join(super::PORTABLE_MARKER)).unwrap();
        std::fs::write(dir.join(super::PORTABLE_MARKER), "no-install copy").unwrap();
        assert!(super::is_portable(Some(&dir)));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_marker_ships_only_in_the_zip() {
        // The installer must never carry it: an installed copy would then
        // stop installing updates.
        let windows: serde_json::Value = serde_json::from_str(WINDOWS).unwrap();
        assert!(!windows.to_string().contains(super::PORTABLE_MARKER));
        assert!(!CONFIG.contains(super::PORTABLE_MARKER));
        let marker = include_str!("../../packaging/portable.txt");
        assert!(marker.contains("Afterhours2015Launcher.exe"));
    }

    #[test]
    fn the_updater_trusts_the_owners_key() {
        // Installed launchers accept only updates signed with this key
        // (minisign key ID 7C31722E0AB52793, created 2026-10-20). Changing
        // it strands every installed launcher: see RELEASING.md.
        assert_eq!(
            config()["plugins"]["updater"]["pubkey"],
            "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDdDMzE3MjJFMEFCNTI3OTMKUldTVEo3VUtMbkl4ZkQ1ZHhpVllNTlVCQTIrYXdMeDZ0bW00ZUZ6VGk4ZUhLaU1xODhBU0wzN2kK"
        );
    }

    #[test]
    fn the_updater_configuration_is_what_the_plugin_accepts() {
        let updater = config()["plugins"]["updater"].clone();
        // The plugin's own deserializer, as it runs when the app starts.
        let parsed: tauri_plugin_updater::Config = serde_json::from_value(updater).unwrap();
        assert!(parsed.require_signed_version);
        assert!(!parsed.allow_downgrades);
        assert_eq!(
            parsed
                .endpoints
                .iter()
                .map(|u| u.as_str())
                .collect::<Vec<_>>(),
            [
                "https://github.com/afterhours-crew/afterhours-2015-launcher/releases/latest/download/latest.json"
            ]
        );
        assert!(!parsed.dangerous_insecure_transport_protocol);
    }

    #[test]
    fn windows_bundles_a_per_user_installer_with_no_program_beside_the_launcher() {
        let config = config();
        assert_eq!(config["bundle"]["createUpdaterArtifacts"], true);
        assert_eq!(
            config["bundle"]["windows"]["nsis"]["installMode"],
            "currentUser"
        );
        let windows: serde_json::Value = serde_json::from_str(WINDOWS).unwrap();
        assert_eq!(windows["bundle"]["targets"], serde_json::json!(["nsis"]));
        // A game's server ships in the game's own folder (games/<id>/server),
        // as a resource; nothing is placed beside the launcher.
        assert!(windows["bundle"].get("externalBin").is_none());
        for (from, to) in windows["bundle"]["resources"].as_object().unwrap() {
            let to = to.as_str().unwrap();
            assert!(to.starts_with("games/"), "{to} is outside games/");
            assert_eq!(from, &format!("binaries/{to}"));
        }
        assert_eq!(windows["mainBinaryName"], "Afterhours2015Launcher");
    }
}
