// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! The server release a game bundles, and the games this launcher is built
//! with.
//!
//! `games/games.json` lists the games. A game that bundles a server says so
//! in `games/<id>/game.json` (the program's name beside the launcher and the
//! notices that ship with it) and pins exactly one release in
//! `games/<id>/server-pin.json`: its repository and tag, the ZIP asset with
//! the SHA-256 that release lists in `SHA256SUMS.txt`, and the SHA-256 of the
//! executable inside that ZIP (from the ZIP's own `build-info.json`).
//! `pnpm sidecar` downloads the ZIP, checks both hashes and extracts the
//! executable to `src-tauri/binaries/games/<id>/server/`, from where the
//! installer takes it to `games/<id>/server/` beside the launcher.
//! `build.rs` refuses to build with a server that does not match its pin,
//! and a game's backend uses the same functions to re-check the installed
//! copy.
//!
//! build.rs compiles this file too (`#[path]`), so it uses nothing but std,
//! serde and sha2.

use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    io::{self, Read},
    path::Path,
};

/// The pin file, in a game's folder.
pub const FILE_NAME: &str = "server-pin.json";

/// The games this launcher is built with, relative to the repository root.
pub const GAMES_FILE: &str = "games/games.json";

/// A game's build manifest, in its folder.
pub const GAME_FILE: &str = "game.json";

/// `games/games.json`.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Games {
    pub games: Vec<Game>,
}

/// A game in the list, and the parts of it that are published and updated
/// on their own.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Game {
    /// Its folder under `games/`, its backend plugin's name and its key in
    /// the settings file.
    pub id: String,
    /// The Discord application the game's presence shows as (its id, which
    /// Discord shows by the application's name); `None` for no presence, as
    /// in a list from before the field.
    #[serde(default)]
    pub discord: Option<String>,
    pub components: Vec<Component>,
}

/// A part of a game with releases of its own, such as its server.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Component {
    pub id: String,
    /// As the window names it.
    pub name: String,
    /// The address that describes its latest release, as GitHub's
    /// `releases/latest` does: its tag, notes, page and files.
    pub releases: String,
    /// The minisign public key its updates must be signed with; `None`
    /// while it only ever arrives with the launcher. Always said, as
    /// `null` when there is none, so a key is never left out by accident.
    #[serde(deserialize_with = "said")]
    pub public_key: Option<String>,
}

/// An optional value that has to be written out, `null` included.
fn said<'de, D: serde::Deserializer<'de>>(deserializer: D) -> Result<Option<String>, D::Error> {
    Option::deserialize(deserializer)
}

impl Games {
    pub fn parse(text: &str) -> Result<Games, String> {
        let games: Games = serde_json::from_str(text)
            .map_err(|e| format!("{GAMES_FILE} is not a list of games: {e}"))?;
        for (at, game) in games.games.iter().enumerate() {
            let id = &game.id;
            if !is_game_id(id) {
                return Err(format!(
                    "{GAMES_FILE}: {id:?} is not a game id (a lowercase letter, then lowercase letters and digits)."
                ));
            }
            if games.games[..at].iter().any(|earlier| &earlier.id == id) {
                return Err(format!("{GAMES_FILE} lists {id} twice."));
            }
            if game
                .discord
                .as_deref()
                .is_some_and(|app| !is_discord_application(app))
            {
                return Err(format!(
                    "{GAMES_FILE}: {id}'s discord is null or a Discord application id (its digits, as a string)."
                ));
            }
            for (at, component) in game.components.iter().enumerate() {
                let name = &component.id;
                let key_ok = component.public_key.as_deref().is_none_or(is_public_key);
                if !is_game_id(name)
                    || game.components[..at].iter().any(|c| &c.id == name)
                    || component.name.trim().is_empty()
                    || !is_web_url(&component.releases)
                    || !key_ok
                {
                    return Err(format!(
                        "{GAMES_FILE}: {id}'s component {name:?} needs a plain id of its own, a name, an https releases address (http only on this PC) and a public key that is null or base64."
                    ));
                }
            }
        }
        Ok(games)
    }

    /// The games' ids, in order.
    pub fn ids(&self) -> impl Iterator<Item = &str> {
        self.games.iter().map(|game| game.id.as_str())
    }
}

/// A Discord application id: a snowflake, 17 to 20 digits.
pub fn is_discord_application(text: &str) -> bool {
    (17..=20).contains(&text.len())
        && text.bytes().all(|b| b.is_ascii_digit())
        && text.parse::<u64>().is_ok()
}

/// An address the launcher fetches from or opens: https, or plain http
/// only to this PC (`127.0.0.1`, `localhost`, `[::1]`), for a local host.
pub fn is_web_url(text: &str) -> bool {
    let (rest, local_only) = if let Some(rest) = text.strip_prefix("https://") {
        (rest, false)
    } else if let Some(rest) = text.strip_prefix("http://") {
        (rest, true)
    } else {
        return false;
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    let host = match authority.strip_prefix('[') {
        Some(v6) => v6.split(']').next().map(|h| format!("[{h}]")),
        None => authority.split(':').next().map(str::to_owned),
    }
    .unwrap_or_default();
    text.len() <= 400
        && text.bytes().all(|b| b.is_ascii_graphic())
        && !host.is_empty()
        && !authority.contains('@')
        && (!local_only || ["127.0.0.1", "localhost", "[::1]"].contains(&host.as_str()))
}

/// `owner/name`.
pub fn is_repository(text: &str) -> bool {
    text.split_once('/').is_some_and(|(owner, name)| {
        [owner, name].iter().all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
        })
    })
}

/// A minisign public key as Tauri's updater takes one: base64, on one line.
pub fn is_public_key(text: &str) -> bool {
    let body = text.trim_end_matches('=');
    (40..=400).contains(&body.len())
        && text.len() - body.len() <= 2
        && body
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"+/".contains(&b))
}

/// A lowercase letter, then lowercase letters and digits; at most 32.
pub fn is_game_id(text: &str) -> bool {
    text.len() <= 32
        && text.bytes().next().is_some_and(|b| b.is_ascii_lowercase())
        && text
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
}

/// `games/<id>/game.json`: what the build has to know of a game.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GameManifest {
    /// The server the game bundles; a game without one has no pin.
    pub server: Option<GameServer>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GameServer {
    /// The program's file name in the game's `server` folder. Its own, so
    /// desktop game detection tells this process from unrelated ones.
    pub file: String,
    /// Files from the server's release that ship beside the program.
    pub notices: Vec<String>,
}

impl GameManifest {
    pub fn parse(text: &str) -> Result<GameManifest, String> {
        let manifest: GameManifest = serde_json::from_str(text)
            .map_err(|e| format!("{GAME_FILE} is not a game manifest: {e}"))?;
        if let Some(server) = &manifest.server {
            let names = std::iter::once(&server.file).chain(&server.notices);
            if !names.clone().all(|name| is_plain_file_name(name)) {
                return Err(format!(
                    "{GAME_FILE}: the server's file and notices must be plain file names."
                ));
            }
            if !server.file.ends_with(".exe") {
                return Err(format!("{GAME_FILE}: the server's file must be a .exe."));
            }
        }
        Ok(manifest)
    }
}

/// Where a file of a game's server sits: beside the launcher once
/// installed, and under `src-tauri/binaries` before bundling. Forward
/// slashes; a relative path.
pub fn server_file(game: &str, name: &str) -> String {
    format!("games/{game}/server/{name}")
}

/// The command names in a game backend's `tauri::generate_handler![…]`
/// list: the last segment of each path. The build gives the game's plugin
/// permission for exactly these.
pub fn handler_commands(source: &str) -> Vec<String> {
    let Some(start) = source.find("generate_handler![") else {
        return Vec::new();
    };
    let rest = &source[start + "generate_handler![".len()..];
    let list = &rest[..rest.find(']').unwrap_or(rest.len())];
    list.split(',')
        .filter_map(|path| path.trim().rsplit("::").next())
        .filter(|name| !name.is_empty())
        .map(str::to_owned)
        .collect()
}

/// Largest pin file accepted; the real one is a few hundred bytes.
pub const MAX_PIN_BYTES: usize = 4096;

/// The only target servers are published for.
pub const BUNDLED_TARGET: &str = "x86_64-pc-windows-msvc";

/// One pinned server release.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Pin {
    /// `owner/name` of the server repository.
    pub repository: String,
    /// Release tag, for example `v0.3.0`.
    pub tag: String,
    /// Release asset holding the executable.
    pub asset: String,
    /// SHA-256 of `asset`, as listed in the release's `SHA256SUMS.txt`.
    pub asset_sha256: String,
    /// Executable inside `asset`.
    pub executable: String,
    /// SHA-256 of `executable`, as recorded in the ZIP's `build-info.json`.
    pub executable_sha256: String,
    /// Where `schemas/` came from: the release's assets, or the minimal
    /// copies vendored here until the server publishes its own.
    pub schemas: SchemaSource,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SchemaSource {
    Vendored,
    Release,
}

impl Pin {
    /// Parse and validate a pin file's text.
    pub fn parse(text: &str) -> Result<Pin, String> {
        if text.len() > MAX_PIN_BYTES {
            return Err(format!("{FILE_NAME} is larger than {MAX_PIN_BYTES} bytes."));
        }
        let pin: Pin = serde_json::from_str(text)
            .map_err(|e| format!("{FILE_NAME} is not a valid pin: {e}"))?;
        pin.validate()?;
        Ok(pin)
    }

    fn validate(&self) -> Result<(), String> {
        if !is_repository(&self.repository) {
            return Err(format!("{FILE_NAME}: repository must be owner/name."));
        }
        if !is_release_tag(&self.tag) {
            return Err(format!("{FILE_NAME}: tag must look like v1.2.3."));
        }
        if !is_plain_file_name(&self.asset) || !is_plain_file_name(&self.executable) {
            return Err(format!(
                "{FILE_NAME}: asset and executable must be plain file names."
            ));
        }
        if !self.executable.ends_with(".exe") {
            return Err(format!("{FILE_NAME}: the executable must be a .exe."));
        }
        if !is_sha256_hex(&self.asset_sha256) || !is_sha256_hex(&self.executable_sha256) {
            return Err(format!(
                "{FILE_NAME}: hashes must be 64 lowercase hexadecimal digits."
            ));
        }
        Ok(())
    }
}

/// 64 lowercase hexadecimal digits.
pub fn is_sha256_hex(text: &str) -> bool {
    text.len() == 64
        && text
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// `v` followed by three dot-separated numbers without leading zeros and an optional
/// `-prerelease` of letters, digits, dots and hyphens.
pub fn is_release_tag(text: &str) -> bool {
    let Some(rest) = text.strip_prefix('v') else {
        return false;
    };
    let (core, pre) = match rest.split_once('-') {
        Some((core, pre)) => (core, Some(pre)),
        None => (rest, None),
    };
    let parts: Vec<&str> = core.split('.').collect();
    let core_ok = parts.len() == 3
        && parts.iter().all(|p| {
            !p.is_empty()
                && p.len() <= 9
                && p.bytes().all(|b| b.is_ascii_digit())
                && (p == &"0" || !p.starts_with('0'))
        });
    let pre_ok = pre.is_none_or(|pre| {
        !pre.is_empty()
            && pre.len() <= 64
            && pre
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    });
    text.len() <= 80 && core_ok && pre_ok
}

fn is_plain_file_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 128
        && name != "."
        && name != ".."
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
}

/// SHA-256 of everything `reader` yields, as lowercase hex.
pub fn sha256_reader(mut reader: impl Read) -> io::Result<String> {
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 64 * 1024];
    loop {
        let read = reader.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

/// SHA-256 of a file, as lowercase hex.
pub fn sha256_file(path: &Path) -> io::Result<String> {
    sha256_reader(std::fs::File::open(path)?)
}

/// Result of comparing a file with its pinned hash.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Check {
    Matches,
    Missing,
    Mismatch { actual: String },
}

/// Compare a file's SHA-256 with `expected`. A missing file is a result,
/// not an error; any other I/O failure is an error.
pub fn check_file(path: &Path, expected: &str) -> io::Result<Check> {
    match sha256_file(path) {
        Ok(actual) if actual == expected => Ok(Check::Matches),
        Ok(actual) => Ok(Check::Mismatch { actual }),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Check::Missing),
        Err(e) => Err(e),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PIN: &str = r#"{
        "repository": "afterhours-crew/afterhours-2015",
        "tag": "v0.3.0",
        "asset": "Afterhours-windows-x64.zip",
        "asset_sha256": "714d8a8ce85189d121ade4ade35f9d6cdc4a8f35cdd8d19e2484332e5322572e",
        "executable": "Afterhours.exe",
        "executable_sha256": "e5ac1e6f28619595b657573a02ac92b04e77279e817bdfc1fc3432f894811efe",
        "schemas": "vendored"
    }"#;

    fn temp(name: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("afterhours-gui-pin-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn every_listed_game_has_a_manifest_and_a_pin_that_parse() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
        let games = Games::parse(&std::fs::read_to_string(root.join(GAMES_FILE)).unwrap()).unwrap();
        for id in games.ids() {
            let dir = root.join("games").join(id);
            let manifest =
                GameManifest::parse(&std::fs::read_to_string(dir.join(GAME_FILE)).unwrap())
                    .unwrap();
            if manifest.server.is_some() {
                let pin = Pin::parse(&std::fs::read_to_string(dir.join(FILE_NAME)).unwrap())
                    .unwrap_or_else(|e| panic!("{id}: {e}"));
                assert!(is_release_tag(&pin.tag), "{id}");
            }
        }
    }

    #[test]
    fn a_valid_pin_parses() {
        let pin = Pin::parse(PIN).unwrap();
        assert_eq!(pin.tag, "v0.3.0");
        assert_eq!(pin.schemas, SchemaSource::Vendored);
        assert_eq!(pin.executable, "Afterhours.exe");
    }

    #[test]
    fn the_games_list_names_each_game_once_with_where_its_components_come_from() {
        let component = r#"{"id": "server", "name": "Server", "releases": "https://example.org/racer/releases/latest", "public_key": null}"#;
        let list = |games: &str| format!(r#"{{"games": [{games}]}}"#);
        let game = |id: &str, components: &str| {
            format!(r#"{{"id": "{id}", "discord": null, "components": [{components}]}}"#)
        };
        let parsed = Games::parse(&list(&format!(
            "{}, {}",
            game("racer", component),
            game("kart2", "")
        )))
        .unwrap();
        assert_eq!(parsed.ids().collect::<Vec<_>>(), ["racer", "kart2"]);
        assert_eq!(
            parsed.games[0].components[0].releases,
            "https://example.org/racer/releases/latest"
        );
        assert_eq!(parsed.games[0].components[0].public_key, None);
        assert!(parsed.games[1].components.is_empty());
        assert_eq!(Games::parse(r#"{"games": []}"#).unwrap().games.len(), 0);
        assert_eq!(parsed.games[0].discord, None);
        let shown = Games::parse(&list(
            r#"{"id": "racer", "discord": "1565749588378259597", "components": []}"#,
        ))
        .unwrap();
        assert_eq!(
            shown.games[0].discord.as_deref(),
            Some("1565749588378259597")
        );
        // A list from before the field has no presence.
        let older = Games::parse(&list(r#"{"id": "racer", "components": []}"#)).unwrap();
        assert_eq!(older.games[0].discord, None);

        let key = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDdDMzE3MjJFMEFCNTI3OTMK";
        let signed = component.replace("null", &format!("\"{key}\""));
        assert_eq!(
            Games::parse(&list(&game("racer", &signed))).unwrap().games[0].components[0]
                .public_key
                .as_deref(),
            Some(key)
        );

        for bad in [
            list(&format!("{}, {}", game("racer", ""), game("racer", ""))),
            list(&game("Racer", "")),
            list(&game("2kart", "")),
            list(&game("../racer", "")),
            list(&game("", "")),
            list(r#"{"id": "racer"}"#),
            list(r#"{"id": "racer", "discord": "racer", "components": []}"#),
            list(r#"{"id": "racer", "discord": "12345", "components": []}"#),
            list(r#"{"id": "racer", "discord": 1565749588378259597, "components": []}"#),
            list(r#"{"id": "racer", "components": [], "extra": 1}"#),
            list(r#""racer""#),
            list(&game("racer", &format!("{component}, {component}"))),
            list(&game(
                "racer",
                &component.replace("https://example.org", "http://example.org"),
            )),
            list(&game(
                "racer",
                &component.replace("https://example.org/racer/releases/latest", "racer"),
            )),
            list(&game("racer", &component.replace("null", "\"\""))),
            list(&game("racer", &component.replace("null", "\"not a key!\""))),
            list(&game("racer", &component.replace("\"Server\"", "\" \""))),
            list(&game(
                "racer",
                r#"{"id": "server", "name": "Server", "releases": "https://a.b/c"}"#,
            )),
            r#"{"games": [], "extra": 1}"#.to_owned(),
            r#"["racer"]"#.to_owned(),
            "{".to_owned(),
        ] {
            assert!(Games::parse(&bad).is_err(), "{bad}");
        }
        assert!(is_game_id("racer16") && !is_game_id(&"a".repeat(33)));
    }

    #[test]
    fn addresses_are_https_or_plain_http_to_this_pc_only() {
        for good in [
            "https://api.github.com/repos/a/b/releases/latest",
            "https://example.org:8443/x",
            "http://127.0.0.1:8787/racer/releases/latest",
            "http://localhost/x",
            "http://[::1]:9000/x",
        ] {
            assert!(is_web_url(good), "{good}");
        }
        for bad in [
            "http://example.org/x",
            "http://127.0.0.2/x",
            "http://localhost.example.org/x",
            "http://127.0.0.1@example.org/x",
            "https://user@example.org/x",
            "ftp://example.org/x",
            "https://",
            "https:///x",
            "https://example.org/a b",
            "file:///etc/passwd",
            "example.org/x",
        ] {
            assert!(!is_web_url(bad), "{bad}");
        }
    }

    #[test]
    fn a_game_manifest_names_its_servers_files_plainly() {
        let manifest = GameManifest::parse(
            r#"{"server": {"file": "RacerServer.exe", "notices": ["LICENSE", "build-info.json"]}}"#,
        )
        .unwrap();
        let server = manifest.server.unwrap();
        assert_eq!(server.file, "RacerServer.exe");
        assert_eq!(server.notices, ["LICENSE", "build-info.json"]);
        assert_eq!(
            server_file("racer", &server.file),
            "games/racer/server/RacerServer.exe"
        );
        // A game without a server of its own.
        assert_eq!(GameManifest::parse("{}").unwrap().server, None);
        for bad in [
            r#"{"server": {"file": "../RacerServer.exe", "notices": []}}"#,
            r#"{"server": {"file": "RacerServer", "notices": []}}"#,
            r#"{"server": {"file": "RacerServer.exe", "notices": ["a/b"]}}"#,
            r#"{"server": {"file": "RacerServer.exe"}}"#,
            r#"{"server": {"file": "RacerServer.exe", "notices": [], "extra": 1}}"#,
            "[]",
        ] {
            assert!(GameManifest::parse(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_backends_commands_are_read_from_its_handler_list() {
        let source = r#"
            Builder::new(ID)
                .invoke_handler(tauri::generate_handler![
                    settings::get_settings,
                    cli::start_session,
                    info,
                ])
                .build()
        "#;
        assert_eq!(
            handler_commands(source),
            ["get_settings", "start_session", "info"]
        );
        assert!(handler_commands("fn plugin() {}").is_empty());
        assert!(handler_commands("tauri::generate_handler![]").is_empty());
    }

    #[test]
    fn invalid_pins_are_refused_with_a_reason() {
        let cases = [
            ("\"tag\": \"v0.3.0\"", "\"tag\": \"0.3.0\"", "tag"),
            ("\"tag\": \"v0.3.0\"", "\"tag\": \"v0.3\"", "tag"),
            ("\"tag\": \"v0.3.0\"", "\"tag\": \"v0.3.0-rc 1\"", "tag"),
            (
                "\"asset_sha256\": \"714d",
                "\"asset_sha256\": \"714D",
                "hashes",
            ),
            (
                "\"executable\": \"Afterhours.exe\"",
                "\"executable\": \"../Afterhours.exe\"",
                "file names",
            ),
            (
                "\"executable\": \"Afterhours.exe\"",
                "\"executable\": \"Afterhours\"",
                ".exe",
            ),
            (
                "\"repository\": \"afterhours-crew/afterhours-2015\"",
                "\"repository\": \"afterhours-2015\"",
                "owner/name",
            ),
            (
                "\"schemas\": \"vendored\"",
                "\"schemas\": \"guessed\"",
                "pin",
            ),
            (
                "\"schemas\": \"vendored\"",
                "\"schemas\": \"vendored\", \"extra\": 1",
                "pin",
            ),
        ];
        for (from, to, reason) in cases {
            let text = PIN.replace(from, to);
            assert_ne!(text, PIN, "case {to} did not change the pin");
            let error = Pin::parse(&text).unwrap_err();
            assert!(error.contains(reason), "{to}: {error}");
        }
        assert!(Pin::parse(&" ".repeat(MAX_PIN_BYTES + 1)).is_err());
        assert!(Pin::parse("{").is_err());
    }

    #[test]
    fn release_tags_follow_semver_with_a_v() {
        for good in ["v0.3.0", "v10.20.30", "v1.0.0-rc.1", "v1.0.0-beta-2"] {
            assert!(is_release_tag(good), "{good}");
        }
        for bad in [
            "",
            "v",
            "v1",
            "v1.2",
            "v1.2.3.4",
            "1.2.3",
            "v1.2.x",
            "v1.2.3-",
            "v1.2.3-a/b",
            "v01.2.3",
        ] {
            assert!(!is_release_tag(bad), "{bad}");
        }
    }

    #[test]
    fn hashing_matches_known_vectors() {
        assert_eq!(
            sha256_reader(&b""[..]).unwrap(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_reader(&b"abc"[..]).unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        // Longer than one read buffer.
        let long = vec![b'a'; 1_000_000];
        assert_eq!(
            sha256_reader(&long[..]).unwrap(),
            "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0"
        );
    }

    #[test]
    fn file_checks_report_match_mismatch_and_missing() {
        let dir = temp("check");
        let path = dir.join("Afterhours-x86_64-pc-windows-msvc.exe");
        let abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert_eq!(check_file(&path, abc).unwrap(), Check::Missing);
        std::fs::write(&path, b"abc").unwrap();
        assert_eq!(check_file(&path, abc).unwrap(), Check::Matches);
        std::fs::write(&path, b"abd").unwrap();
        assert!(matches!(
            check_file(&path, abc).unwrap(),
            Check::Mismatch { actual } if is_sha256_hex(&actual) && actual != abc
        ));
        std::fs::remove_dir_all(dir).unwrap();
    }
}
