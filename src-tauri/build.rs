// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! For each game in `games/games.json`: gives its backend plugin permission
//! for the commands its handler lists, hands the server release it pins to
//! the app (`GAME_<ID>_SERVER_*`), and refuses to build a Windows app whose
//! copy of that server is not the pinned one. `pnpm sidecar` puts the
//! verified executables in place.

#[allow(dead_code)]
#[path = "src/pin.rs"]
mod pin;

use std::path::{Path, PathBuf};

fn read(path: &Path) -> String {
    println!("cargo:rerun-if-changed={}", path.display());
    std::fs::read_to_string(path).unwrap_or_else(|e| panic!("cannot read {}: {e}", path.display()))
}

/// The build keeps these names for its whole run.
fn keep(text: String) -> &'static str {
    Box::leak(text.into_boxed_str())
}

fn main() {
    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let root = manifest.join("..");
    let target = std::env::var("TARGET").expect("TARGET");
    let games =
        pin::Games::parse(&read(&root.join(pin::GAMES_FILE))).unwrap_or_else(|e| panic!("{e}"));

    let mut attributes = tauri_build::Attributes::new();
    for listed in &games.games {
        let id = listed.id.as_str();
        let dir = root.join("games").join(id);

        // The window may call exactly the commands the game's plugin handles.
        let commands = pin::handler_commands(&read(&dir.join("backend").join("mod.rs")));
        if commands.is_empty() {
            panic!("games/{id}/backend/mod.rs lists no commands in tauri::generate_handler![…].");
        }
        let commands: Vec<&'static str> = commands.into_iter().map(keep).collect();
        attributes = attributes.plugin(
            keep(id.to_owned()),
            tauri_build::InlinedPlugin::new()
                .commands(Box::leak(commands.into_boxed_slice()))
                .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands),
        );

        let game = pin::GameManifest::parse(&read(&dir.join(pin::GAME_FILE)))
            .unwrap_or_else(|e| panic!("games/{id}: {e}"));
        let Some(server) = game.server else { continue };
        let pin = pin::Pin::parse(&read(&dir.join(pin::FILE_NAME)))
            .unwrap_or_else(|e| panic!("games/{id}: {e}"));
        let name = id.to_uppercase();
        println!(
            "cargo:rustc-env=GAME_{name}_SERVER_REPOSITORY={}",
            pin.repository
        );
        println!("cargo:rustc-env=GAME_{name}_SERVER_TAG={}", pin.tag);
        println!(
            "cargo:rustc-env=GAME_{name}_SERVER_SHA256={}",
            pin.executable_sha256
        );
        println!("cargo:rustc-env=GAME_{name}_SERVER_FILE={}", server.file);
        // For updates of the server on its own (src/components.rs): what its
        // release holds, and the key the games list gives for it ("" for none).
        println!("cargo:rustc-env=GAME_{name}_SERVER_ASSET={}", pin.asset);
        println!(
            "cargo:rustc-env=GAME_{name}_SERVER_EXECUTABLE={}",
            pin.executable
        );
        println!(
            "cargo:rustc-env=GAME_{name}_SERVER_NOTICES={}",
            server.notices.join(",")
        );
        let source = listed
            .components
            .iter()
            .find(|component| component.id == "server")
            .unwrap_or_else(|| panic!("{} lists no server component for {id}.", pin::GAMES_FILE));
        if source.repository != pin.repository {
            panic!(
                "games/{id} pins its server from {}, but {} says it comes from {}.",
                pin.repository,
                pin::GAMES_FILE,
                source.repository
            );
        }
        println!(
            "cargo:rustc-env=GAME_{name}_SERVER_PUBLIC_KEY={}",
            source.public_key.as_deref().unwrap_or("")
        );

        // Only Windows bundles servers (tauri.windows.conf.json). Elsewhere a
        // game runs whatever its development override names.
        if target.contains("windows") {
            if target != pin::BUNDLED_TARGET {
                panic!(
                    "{} {} is published for {} only, not {target}.",
                    pin.repository,
                    pin.tag,
                    pin::BUNDLED_TARGET
                );
            }
            let placed = manifest
                .join("binaries")
                .join(pin::server_file(id, &server.file));
            println!("cargo:rerun-if-changed={}", placed.display());
            let check = pin::check_file(&placed, &pin.executable_sha256)
                .unwrap_or_else(|e| panic!("cannot read {}: {e}", placed.display()));
            match check {
                pin::Check::Matches => {}
                pin::Check::Missing => panic!(
                    "{} is missing. Run `pnpm sidecar` to download and verify {} {}.",
                    placed.display(),
                    pin.executable,
                    pin.tag
                ),
                pin::Check::Mismatch { actual } => panic!(
                    "{} has SHA-256 {actual}, but games/{id}/{} pins {} {} at {}. Run `pnpm sidecar` \
                     again; never edit the pin to match a file.",
                    placed.display(),
                    pin::FILE_NAME,
                    pin.executable,
                    pin.tag,
                    pin.executable_sha256
                ),
            }
        }
    }

    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
