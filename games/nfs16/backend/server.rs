// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! Which bundled Afterhours server executable the launcher runs.
//!
//! Release builds always run the copy bundled in this game's folder beside
//! the launcher (`games/nfs16/server`), which `build.rs` checked against
//! `../server-pin.json`. Development builds may run
//! another build named by `AFTERHOURS_EXE` instead: an `Afterhours.exe` built
//! from an afterhours-2015 checkout (`cargo build -p nfs-afterhours-bundle`).
//! A standalone `nfs-afterhours` takes the same commands but, without
//! `--server`, looks for `nfs-server` next to itself, so its `check` fails
//! here. Release builds ignore the variable, so a leftover development
//! setting can never make an installed launcher run a different server
//! against a tester's saves.
//!
//! Distributions use `Afterhours2015Server.exe` to distinguish this
//! process from unrelated games in desktop game detection. A copy from
//! before games had folders of their own sits beside the launcher, under
//! that name or as `Afterhours.exe`; both remain supported, after the
//! game's folder.

use crate::{components, pin};
use serde::Serialize;
use std::{
    ffi::OsString,
    path::{Path, PathBuf},
    sync::OnceLock,
};

/// Development override for the server executable.
pub const OVERRIDE_ENV: &str = "AFTERHOURS_EXE";

/// The pinned release, from `../server-pin.json` via build.rs.
pub const PINNED_REPOSITORY: &str = env!("GAME_NFS16_SERVER_REPOSITORY");
pub const PINNED_TAG: &str = env!("GAME_NFS16_SERVER_TAG");
pub const PINNED_SHA256: &str = env!("GAME_NFS16_SERVER_SHA256");
/// The program's file name in the game's `server` folder, from `../game.json`.
pub const BUNDLED_FILE: &str = env!("GAME_NFS16_SERVER_FILE");

/// What the server's release holds, from `../server-pin.json`.
const RELEASE_ASSET: &str = env!("GAME_NFS16_SERVER_ASSET");
const RELEASE_EXECUTABLE: &str = env!("GAME_NFS16_SERVER_EXECUTABLE");
const NOTICES: &str = env!("GAME_NFS16_SERVER_NOTICES");
/// The key its own updates must be signed with, from `games/games.json`;
/// empty while it only ever arrives with the launcher.
const RELEASES: &str = env!("GAME_NFS16_SERVER_RELEASES");
const PUBLIC_KEY: &str = env!("GAME_NFS16_SERVER_PUBLIC_KEY");

/// The server as a component that can update on its own
/// (`crate::components`).
pub fn component() -> components::Component {
    components::Component {
        game: super::ID,
        id: "server",
        releases: RELEASES,
        public_key: (!PUBLIC_KEY.is_empty()).then_some(PUBLIC_KEY),
        asset: RELEASE_ASSET,
        executable: RELEASE_EXECUTABLE,
        file: BUNDLED_FILE,
        notices: NOTICES.split(',').filter(|name| !name.is_empty()).collect(),
        bundled_tag: PINNED_TAG,
    }
}

/// Where downloaded releases of the server are kept, set when the plugin
/// starts (the app's local data folder is only known then).
static STORE: OnceLock<PathBuf> = OnceLock::new();

pub fn set_store(local_data: &Path) {
    let _ = STORE.set(components::store_dir(local_data, &component()));
}

pub fn store() -> Option<&'static Path> {
    STORE.get().map(PathBuf::as_path)
}

/// A downloaded release in use: newer than the bundled copy, and intact.
fn downloaded() -> Option<components::Active> {
    components::active(&component(), store()?)
}

/// The server version in use: a newer download's, else the bundled one.
pub fn in_use_tag() -> String {
    downloaded().map_or_else(|| PINNED_TAG.to_owned(), |active| active.tag)
}

/// Whether this build honours `AFTERHOURS_EXE`.
pub const OVERRIDE_ALLOWED: bool = cfg!(debug_assertions);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    /// The pinned copy installed next to the launcher.
    Bundled,
    /// A newer release the launcher downloaded and verified
    /// (`crate::components`).
    Downloaded,
    /// `AFTERHOURS_EXE` in a development build.
    Override,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Server {
    pub path: PathBuf,
    pub source: Source,
}

/// The bundled executable's file name on this platform. The published
/// program is a Windows one; elsewhere the name has no suffix, for tests.
pub fn bundled_file_name() -> String {
    let stem = BUNDLED_FILE.strip_suffix(".exe").unwrap_or(BUNDLED_FILE);
    format!("{stem}{}", std::env::consts::EXE_SUFFIX)
}

/// Where the bundled executable sits, from the launcher's folder: in this
/// game's own folder.
pub fn bundled_path(launcher_dir: &Path) -> PathBuf {
    launcher_dir.join(pin::server_file(super::ID, &bundled_file_name()))
}

/// Decide which executable to run. Pure apart from checking that the
/// chosen file exists, so the rules are tested without a real install.
pub fn resolve(
    override_value: Option<OsString>,
    override_allowed: bool,
    launcher_dir: Option<&Path>,
    downloaded: Option<PathBuf>,
) -> Result<Server, String> {
    if override_allowed && let Some(value) = override_value.filter(|v| !v.is_empty()) {
        let path = PathBuf::from(value);
        return if path.is_file() {
            Ok(Server {
                path,
                source: Source::Override,
            })
        } else {
            Err(format!(
                "{OVERRIDE_ENV} names {}, which is not a file.",
                path.display()
            ))
        };
    }
    // A newer release the launcher downloaded comes before the copy it was
    // built with; `crate::components` has checked that it is both.
    if let Some(path) = downloaded.filter(|path| path.is_file()) {
        return Ok(Server {
            path,
            source: Source::Downloaded,
        });
    }
    // The game's own folder first; then where earlier versions kept it,
    // beside the launcher, under its distribution name or the server's own.
    let bundled = launcher_dir.and_then(|dir| {
        [
            bundled_path(dir),
            dir.join(bundled_file_name()),
            dir.join(format!("Afterhours{}", std::env::consts::EXE_SUFFIX)),
        ]
        .into_iter()
        .find(|path| path.is_file())
    });
    match bundled {
        Some(path) => Ok(Server {
            path,
            source: Source::Bundled,
        }),
        _ if cfg!(windows) => {
            Err("The bundled Afterhours server is missing. Reinstall the launcher.".to_owned())
        }
        _ => Err(format!(
            "This platform has no bundled server. In a development build, set {OVERRIDE_ENV} \
             to an nfs-afterhours build from afterhours-2015."
        )),
    }
}

/// Resolve for this process: its environment and its own directory.
pub fn current() -> Result<Server, String> {
    let launcher_dir = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf));
    resolve(
        std::env::var_os(OVERRIDE_ENV),
        OVERRIDE_ALLOWED,
        launcher_dir.as_deref(),
        downloaded().map(|active| active.path),
    )
}

/// What Settings → About shows about the server.
#[derive(Debug, Clone, Serialize)]
pub struct ServerInfo {
    pub repository: &'static str,
    pub pinned_tag: &'static str,
    /// The version in use: a newer download's, else the pinned one.
    pub in_use_tag: String,
    pub pinned_sha256: &'static str,
    pub override_allowed: bool,
    pub path: Option<PathBuf>,
    pub source: Option<Source>,
    /// The first line `--version` printed, when it ran.
    pub version_line: Option<String>,
    /// Whether the bundled file still has the pinned hash. `None` for an
    /// override or when no file was found.
    pub matches_pin: Option<bool>,
    /// Features the server reports in `version --json` (contract v1), such
    /// as `profile` or `map`. `None` for servers without that command,
    /// which report none: screens that need one say "Coming later".
    pub capabilities: Option<Vec<String>>,
    pub error: Option<String>,
}

/// Most capabilities read from one server, and the longest name.
const MAX_CAPABILITIES: usize = 64;
const MAX_CAPABILITY_LEN: usize = 64;

/// The `capabilities` array of `version --json`, bounded; anything
/// malformed is no capabilities at all rather than a guess.
pub fn parse_capabilities(stdout: &str) -> Option<Vec<String>> {
    let value: serde_json::Value = serde_json::from_str(stdout.trim()).ok()?;
    let list = value.get("capabilities")?.as_array()?;
    if list.len() > MAX_CAPABILITIES {
        return None;
    }
    list.iter()
        .map(|item| {
            item.as_str()
                .filter(|name| {
                    !name.is_empty()
                        && name.len() <= MAX_CAPABILITY_LEN
                        && name.bytes().all(|b| {
                            b.is_ascii_lowercase() || b.is_ascii_digit() || b"-_".contains(&b)
                        })
                })
                .map(str::to_owned)
        })
        .collect()
}

/// Locate the server, ask it for its version and re-check its hash.
pub fn info() -> ServerInfo {
    let mut info = ServerInfo {
        repository: PINNED_REPOSITORY,
        pinned_tag: PINNED_TAG,
        in_use_tag: in_use_tag(),
        pinned_sha256: PINNED_SHA256,
        override_allowed: OVERRIDE_ALLOWED,
        path: None,
        source: None,
        version_line: None,
        matches_pin: None,
        capabilities: None,
        error: None,
    };
    let server = match current() {
        Ok(server) => server,
        Err(e) => {
            info.error = Some(e);
            return info;
        }
    };
    if server.source == Source::Bundled {
        info.matches_pin = pin::sha256_file(&server.path)
            .ok()
            .map(|actual| actual == PINNED_SHA256);
    }
    match super::cli::run_raw(
        &server.path,
        &["--version".to_owned()],
        std::time::Duration::from_secs(10),
    ) {
        Ok(output) if output.code == Some(0) => {
            info.version_line = output
                .stdout
                .lines()
                .map(str::trim)
                .find(|l| !l.is_empty())
                .map(str::to_owned);
        }
        Ok(output) => info.error = Some(output.last_stderr_line()),
        Err(e) => info.error = Some(e),
    }
    // v0.3.0 has no `version` command and refuses it; that is no capabilities.
    let args = ["version".to_owned(), "--json".to_owned()];
    if let Ok(output) = super::cli::run_raw(&server.path, &args, std::time::Duration::from_secs(10))
        && output.code == Some(0)
    {
        info.capabilities = parse_capabilities(&output.stdout);
    }
    info.path = Some(server.path);
    info.source = Some(server.source);
    info
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "afterhours-gui-server-{name}-{}",
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn the_pin_reaches_the_app() {
        assert!(pin::is_release_tag(PINNED_TAG));
        assert!(pin::is_sha256_hex(PINNED_SHA256));
        assert!(PINNED_REPOSITORY.contains('/'));
        let text = include_str!("../server-pin.json");
        let pinned = pin::Pin::parse(text).unwrap();
        assert_eq!(pinned.tag, PINNED_TAG);
        assert_eq!(pinned.executable_sha256, PINNED_SHA256);
        let game = pin::GameManifest::parse(include_str!("../game.json")).unwrap();
        assert_eq!(game.server.unwrap().file, BUNDLED_FILE);
        assert_eq!(BUNDLED_FILE, "Afterhours2015Server.exe");
    }

    #[test]
    fn capabilities_come_only_from_a_well_formed_version_report() {
        let report = r#"{"version":1,"program":"Afterhours","capabilities":["profile","sessions","events"]}"#;
        assert_eq!(
            parse_capabilities(report),
            Some(vec!["profile".into(), "sessions".into(), "events".into()])
        );
        assert_eq!(parse_capabilities(r#"{"capabilities":[]}"#), Some(vec![]));
        for bad in [
            "",
            "Afterhours 0.3.0 (v0.3.0 / 68aaaac)",
            r#"{"version":1}"#,
            r#"{"capabilities":"map"}"#,
            r#"{"capabilities":["map",3]}"#,
            r#"{"capabilities":["Map"]}"#,
            r#"{"capabilities":["../x"]}"#,
        ] {
            assert_eq!(parse_capabilities(bad), None, "{bad}");
        }
        let many: Vec<String> = (0..=MAX_CAPABILITIES)
            .map(|i| format!("\"c{i}\""))
            .collect();
        assert_eq!(
            parse_capabilities(&format!(r#"{{"capabilities":[{}]}}"#, many.join(","))),
            None
        );
    }

    #[test]
    fn the_bundled_copy_is_used_unless_a_development_override_names_a_file() {
        let dir = temp("resolve");
        let bundled = bundled_path(&dir);
        assert!(
            bundled.ends_with(
                Path::new("games")
                    .join("nfs16")
                    .join("server")
                    .join(bundled_file_name())
            )
        );
        let other = dir.join("nfs-afterhours-dev");
        std::fs::create_dir_all(bundled.parent().unwrap()).unwrap();
        std::fs::write(&bundled, b"x").unwrap();
        std::fs::write(&other, b"x").unwrap();

        let plain = resolve(None, true, Some(&dir), None).unwrap();
        assert_eq!(plain.source, Source::Bundled);
        assert_eq!(plain.path, bundled);

        let dev = resolve(Some(other.clone().into()), true, Some(&dir), None).unwrap();
        assert_eq!((dev.source, dev.path), (Source::Override, other.clone()));

        // Release builds ignore the variable entirely.
        let release = resolve(Some(other.into()), false, Some(&dir), None).unwrap();
        assert_eq!(release.source, Source::Bundled);

        // An empty variable is unset; a wrong one is an error, not a fallback.
        assert_eq!(
            resolve(Some(OsString::new()), true, Some(&dir), None)
                .unwrap()
                .source,
            Source::Bundled
        );
        let wrong = resolve(Some(dir.join("missing").into()), true, Some(&dir), None).unwrap_err();
        assert!(wrong.contains(OVERRIDE_ENV));

        std::fs::remove_file(&bundled).unwrap();
        let missing = resolve(None, true, Some(&dir), None).unwrap_err();
        assert!(missing.contains("bundled") || missing.contains(OVERRIDE_ENV));
        assert!(resolve(None, true, None, None).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_games_own_folder_comes_before_a_copy_left_beside_the_launcher() {
        let dir = temp("own-folder");
        let own = bundled_path(&dir);
        let beside = dir.join(bundled_file_name());
        std::fs::create_dir_all(own.parent().unwrap()).unwrap();
        std::fs::write(&own, b"this version").unwrap();
        std::fs::write(&beside, b"an earlier version").unwrap();
        assert_eq!(resolve(None, false, Some(&dir), None).unwrap().path, own);

        // An installation from before games had folders still works.
        std::fs::remove_file(&own).unwrap();
        assert_eq!(resolve(None, false, Some(&dir), None).unwrap().path, beside);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_verified_newer_download_comes_before_the_bundled_copy_but_not_a_development_override() {
        let dir = temp("downloaded");
        let bundled = bundled_path(&dir);
        std::fs::create_dir_all(bundled.parent().unwrap()).unwrap();
        std::fs::write(&bundled, b"built with").unwrap();
        let newer = dir.join("store").join("v9.9.9").join(bundled_file_name());
        std::fs::create_dir_all(newer.parent().unwrap()).unwrap();
        std::fs::write(&newer, b"downloaded").unwrap();

        let used = resolve(None, false, Some(&dir), Some(newer.clone())).unwrap();
        assert_eq!(
            (used.source, used.path),
            (Source::Downloaded, newer.clone())
        );
        // Without a launcher folder too: the download stands on its own.
        assert_eq!(
            resolve(None, false, None, Some(newer.clone()))
                .unwrap()
                .source,
            Source::Downloaded
        );
        // A development build's override still names what runs.
        let dev = resolve(
            Some(bundled.clone().into()),
            true,
            Some(&dir),
            Some(newer.clone()),
        );
        assert_eq!(dev.unwrap().source, Source::Override);
        // A download that is gone from disk falls back to the bundled copy.
        std::fs::remove_file(&newer).unwrap();
        let back = resolve(None, false, Some(&dir), Some(newer)).unwrap();
        assert_eq!((back.source, back.path), (Source::Bundled, bundled));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn the_server_is_a_component_the_games_list_and_its_pin_describe() {
        let component = component();
        assert_eq!((component.game, component.id), ("nfs16", "server"));
        assert_eq!(component.bundled_tag, PINNED_TAG);
        assert_eq!(component.file, BUNDLED_FILE);
        let pinned = pin::Pin::parse(include_str!("../server-pin.json")).unwrap();
        assert_eq!(component.asset, pinned.asset);
        assert_eq!(component.executable, pinned.executable);
        let game = pin::GameManifest::parse(include_str!("../game.json")).unwrap();
        assert_eq!(component.notices, game.server.unwrap().notices);
        // The key is the one the games list gives, and no key means no updates of its own.
        let games = pin::Games::parse(include_str!("../../games.json")).unwrap();
        let listed = games.games.iter().find(|g| g.id == "nfs16").unwrap();
        let source = listed.components.iter().find(|c| c.id == "server").unwrap();
        assert_eq!(component.public_key, source.public_key.as_deref());
        assert_eq!(component.releases, source.releases);
    }

    #[test]
    fn a_distinct_package_uses_its_server_even_with_a_legacy_copy_present() {
        let dir = temp("distinct-name");
        let distinct = dir.join(format!(
            "Afterhours2015Server{}",
            std::env::consts::EXE_SUFFIX
        ));
        let legacy = dir.join(format!("Afterhours{}", std::env::consts::EXE_SUFFIX));
        std::fs::write(&distinct, b"new package").unwrap();
        std::fs::write(&legacy, b"old package").unwrap();

        // Installed/release behavior ignores a development override and uses
        // the explicitly named copy, never the leftover legacy executable.
        let selected = resolve(Some(legacy.clone().into()), false, Some(&dir), None).unwrap();
        assert_eq!(selected.path, distinct);
        assert_eq!(selected.source, Source::Bundled);

        // Existing installations with only the legacy name still work.
        std::fs::remove_file(distinct).unwrap();
        assert_eq!(resolve(None, false, Some(&dir), None).unwrap().path, legacy);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
