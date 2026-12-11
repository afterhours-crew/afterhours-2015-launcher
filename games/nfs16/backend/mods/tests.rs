// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

use super::*;
use std::sync::atomic::{AtomicUsize, Ordering};

/// A fresh folder for one test, removed when it ends.
struct Dir(PathBuf);

impl Dir {
    fn new(name: &str) -> Self {
        static NEXT: AtomicUsize = AtomicUsize::new(0);
        let dir = std::env::temp_dir().join(format!(
            "afterhours-gui-mods-{name}-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }
}

impl Drop for Dir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// One file of a folder, as the folder's listing finds it.
fn read(dir: &Path, file: &str, pictures: bool) -> Option<(ModFile, Vec<Vec<u8>>)> {
    read_mod(dir, file, pictures, &listing(dir).unwrap())
}

fn write(path: &Path, bytes: impl AsRef<[u8]>) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, bytes).unwrap();
}

/// A one-pixel PNG's first bytes are enough for the picture sniffing.
const PNG: &[u8] = b"\x89PNG\r\n\x1a\nicon";
const JPEG: &[u8] = &[0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3];

struct FbMod<'a> {
    version: u32,
    profile: &'a str,
    details: [&'a str; 6],
    /// The icon, then screenshots; `None` is a record without data.
    pictures: Vec<Option<&'a [u8]>>,
}

/// The `.fbmod` layout as Frosty Mod Manager 1.0.6 writes it.
fn fbmod(m: &FbMod) -> Vec<u8> {
    let mut head = Vec::new();
    head.extend(FBMOD_MAGIC.to_le_bytes());
    head.extend(m.version.to_le_bytes());
    let data_offset_at = head.len();
    head.extend(0i64.to_le_bytes());
    let blobs: Vec<&[u8]> = m.pictures.iter().flatten().copied().collect();
    head.extend((blobs.len() as i32).to_le_bytes());
    head.push(m.profile.len() as u8);
    head.extend(m.profile.as_bytes());
    head.extend(1_449_064_563i32.to_le_bytes());
    let fields = if m.version >= 5 { 6 } else { 5 };
    for text in &m.details[..fields] {
        head.extend(text.as_bytes());
        head.push(0);
    }
    head.extend((m.pictures.len() as i32 + 1).to_le_bytes());
    let mut index = 0i32;
    for picture in &m.pictures {
        head.push(0); // embedded
        match picture {
            Some(bytes) => {
                head.extend(index.to_le_bytes());
                index += 1;
                head.extend(b"picture\0");
                head.extend([0u8; 20]);
                head.extend((bytes.len() as i64).to_le_bytes());
                head.push(0);
                head.extend(0i32.to_le_bytes());
                if m.version >= 3 {
                    head.push(0);
                }
                if m.version <= 3 {
                    head.extend(0i32.to_le_bytes());
                }
                head.extend(0i32.to_le_bytes());
            }
            None => {
                head.extend((-1i32).to_le_bytes());
                if m.version > 3 {
                    head.push(0);
                    head.extend(0i32.to_le_bytes());
                }
            }
        }
    }
    // Game data follows the pictures; its layout differs per type.
    head.push(1);
    head.extend([0xAB; 9]);
    let data_offset = head.len() as i64;
    head[data_offset_at..data_offset_at + 8].copy_from_slice(&data_offset.to_le_bytes());
    let mut offset = 0i64;
    for blob in &blobs {
        head.extend(offset.to_le_bytes());
        head.extend((blob.len() as i64).to_le_bytes());
        offset += blob.len() as i64;
    }
    for blob in &blobs {
        head.extend(*blob);
    }
    head
}

fn neon(version: u32) -> Vec<u8> {
    fbmod(&FbMod {
        version,
        profile: "NFS16",
        details: [
            "Neon Nights",
            "Somebody",
            "Visuals",
            "1.2",
            "Brighter neon.\nNo gameplay changes.",
            "https://example.org/neon",
        ],
        pictures: vec![Some(PNG), Some(JPEG), None, Some(PNG), None, None],
    })
}

/// The `.fbcollection` layout as Frosty Mod Manager 1.0.6 writes it.
fn collection(manifest: &str, icon: &[u8], shots: &[&[u8]]) -> Vec<u8> {
    let mut out = Vec::new();
    out.extend(COLLECTION_MAGIC.to_le_bytes());
    out.extend(1u32.to_le_bytes());
    let header = out.len();
    out.extend([0u8; 20]);
    let manifest_at = out.len() as u32;
    out.extend(manifest.as_bytes());
    let icon_at = out.len() as u32;
    out.extend(icon);
    let shots_at = out.len() as u32;
    out.extend((shots.len() as i32).to_le_bytes());
    for shot in shots {
        out.extend((shot.len() as i32).to_le_bytes());
        out.extend(*shot);
    }
    let mut fields = Vec::new();
    fields.extend(manifest_at.to_le_bytes());
    fields.extend((manifest.len() as i32).to_le_bytes());
    fields.extend(icon_at.to_le_bytes());
    fields.extend((icon.len() as i32).to_le_bytes());
    fields.extend(shots_at.to_le_bytes());
    out[header..header + 20].copy_from_slice(&fields);
    out
}

/// A directory link as Frosty Mod Manager makes one (`mklink /D`); a
/// junction resolves the same way on Windows and needs no privilege.
fn link_dir(target: &Path, link: &Path) {
    #[cfg(unix)]
    std::os::unix::fs::symlink(target, link).unwrap();
    // `mklink` takes only backslashes; the tests join "ModData/Pack/Data".
    #[cfg(windows)]
    {
        let windows = |p: &Path| p.to_string_lossy().replace('/', "\\");
        assert!(
            std::process::Command::new("cmd")
                .args(["/C", "mklink", "/J"])
                .arg(windows(link))
                .arg(windows(target))
                .stdout(std::process::Stdio::null())
                .status()
                .unwrap()
                .success()
        );
    }
}

fn mods_json(entries: &[(&str, &str)]) -> String {
    let items: Vec<serde_json::Value> = entries
        .iter()
        .map(|(name, file)| {
            serde_json::json!({
                "Name": name, "Version": "1.0", "Category": "Visuals", "Link": "", "FileName": file
            })
        })
        .collect();
    // Frosty writes JSON with a byte-order mark.
    format!("\u{feff}{}", serde_json::Value::Array(items))
}

/// A DbObject root object as Frosty's `layout.toc` holds one: a list of
/// superbundles, then the game version it is for (`head`).
fn layout_body(head: i32) -> Vec<u8> {
    let mut members = vec![1u8];
    members.extend(b"superBundles\0");
    members.extend([1, 0]); // an empty list: its size, then its end
    members.push(7);
    members.extend(b"name\0");
    members.extend([3]);
    members.extend(b"Win");
    members.push(8);
    members.extend(b"head\0");
    members.extend(head.to_le_bytes());
    members.push(0);
    let mut out = vec![0x82, u8::try_from(members.len()).unwrap()];
    out.extend(members);
    out
}

/// `layout_body` behind the clear header the game's files carry.
fn layout(head: i32) -> Vec<u8> {
    let mut out = vec![0u8; 0x22C];
    out[..4].copy_from_slice(&[0x00, 0xD1, 0xCE, 0x03]);
    out.extend(layout_body(head));
    out
}

/// A game folder at version 1234 with `Data`, and a pack built from it with
/// `mods`: its layout for that version and, written last, its list of mods.
fn game_with_pack(dir: &Path, pack: &str, mods: &[(&str, &str)]) -> PathBuf {
    let game = dir.join("game");
    write(&game.join("Data/layout.toc"), b"toc");
    write(&game.join("Update/Patch/Data/layout.toc"), layout(1234));
    let root = game.join("ModData").join(pack);
    write(&root.join("Update/Patch/Data/layout.toc"), layout(1234));
    write(&root.join("Update/Patch/Data/mods.json"), mods_json(mods));
    link_dir(&game.join("Data"), &root.join("Data"));
    game
}

#[test]
fn reads_the_game_version_a_layout_is_for() {
    assert_eq!(layout_head(&layout(1234)), Some(1234));
    assert_eq!(layout_head(&layout_body(77)), Some(77), "no header");
    // XORed with the header's key, masked as the game's files are.
    let key: Vec<u8> = (0..260u32).map(|i| (i * 37 % 251) as u8).collect();
    let mut keyed = vec![0u8; 0x22C];
    keyed[..4].copy_from_slice(&[0x00, 0xD1, 0xCE, 0x01]);
    keyed[0x128..0x128 + 260].copy_from_slice(&key);
    for (i, byte) in layout_body(5150).iter().enumerate() {
        keyed.push(byte ^ key[i % 257] ^ 0x7B);
    }
    assert_eq!(layout_head(&keyed), Some(5150));
    // Anything else tells nothing.
    for bad in [
        &b""[..],
        b"not a layout",
        &layout(1)[..0x230],
        &[0x82, 2, 0, 0][..],
    ] {
        assert_eq!(layout_head(bad), None, "{bad:?}");
    }
}

#[test]
fn reads_a_current_fbmod_with_its_pictures() {
    let dir = Dir::new("fbmod");
    write(&dir.0.join("neon.fbmod"), neon(5));
    write(&dir.0.join("neon_01.archive"), [0u8; 100]);
    let (m, shots) = read(&dir.0, "neon.fbmod", true).unwrap();
    assert_eq!(m.kind, ModKind::Mod);
    assert_eq!(m.title.as_deref(), Some("Neon Nights"));
    assert_eq!(m.author.as_deref(), Some("Somebody"));
    assert_eq!(m.category.as_deref(), Some("Visuals"));
    assert_eq!(m.version.as_deref(), Some("1.2"));
    assert_eq!(
        m.description.as_deref(),
        Some("Brighter neon.\nNo gameplay changes.")
    );
    assert_eq!(m.link.as_deref(), Some("https://example.org/neon"));
    assert_eq!(m.format, Some(5));
    assert_eq!(m.profile.as_deref(), Some("NFS16"));
    assert!(
        m.icon
            .as_deref()
            .unwrap()
            .starts_with("data:image/png;base64,")
    );
    // The empty record between them is not a screenshot.
    assert_eq!(m.screenshots, 2);
    assert_eq!(shots, vec![JPEG.to_vec(), PNG.to_vec()]);
    // The archive belongs to the mod.
    assert_eq!(m.size_bytes, neon(5).len() as u64 + 100);
}

#[test]
fn reads_older_binary_layouts() {
    let dir = Dir::new("old");
    for version in [1, 3, 4] {
        let name = format!("v{version}.fbmod");
        write(&dir.0.join(&name), neon(version));
        let (m, shots) = read(&dir.0, &name, true).unwrap();
        assert_eq!(m.kind, ModKind::Mod, "version {version}");
        assert_eq!(m.title.as_deref(), Some("Neon Nights"));
        // The mod page link arrived in version 5.
        assert_eq!(m.link, None);
        assert!(m.icon.is_some(), "version {version}");
        assert_eq!(shots.len(), 2, "version {version}");
    }
}

#[test]
fn tells_other_games_legacy_and_damaged_files_apart() {
    let dir = Dir::new("kinds");
    let mut other = FbMod {
        version: 5,
        profile: "NFSPayback",
        details: ["Payback thing", "", "", "", "", ""],
        pictures: vec![None],
    };
    write(&dir.0.join("other.fbmod"), fbmod(&other));
    let (m, _) = read(&dir.0, "other.fbmod", false).unwrap();
    assert_eq!(m.kind, ModKind::OtherGame);
    assert_eq!(m.profile.as_deref(), Some("NFSPayback"));
    // An empty category reads as Frosty's "Misc".
    assert_eq!(m.category.as_deref(), Some("Misc"));

    write(&dir.0.join("legacy.fbmod"), b"FBMODV2\0 old database");
    assert_eq!(
        read(&dir.0, "legacy.fbmod", false).unwrap().0.kind,
        ModKind::Legacy
    );

    let mut cut = neon(5);
    cut.truncate(40);
    write(&dir.0.join("cut.fbmod"), cut);
    assert_eq!(
        read(&dir.0, "cut.fbmod", false).unwrap().0.kind,
        ModKind::Unreadable
    );

    other.version = 9;
    write(&dir.0.join("future.fbmod"), fbmod(&other));
    assert_eq!(
        read(&dir.0, "future.fbmod", false).unwrap().0.kind,
        ModKind::Unreadable
    );

    write(&dir.0.join("readme.txt"), b"not a mod");
    assert!(read(&dir.0, "readme.txt", false).is_none());
}

#[test]
fn pictures_pointing_outside_the_file_are_left_out() {
    let dir = Dir::new("bounds");
    let mut bytes = neon(5);
    // The first table entry's size: far past the end of the file.
    let data = u64::from_le_bytes(bytes[12..20].try_into().unwrap()) as usize;
    bytes[data + 8..data + 16].copy_from_slice(&(1i64 << 40).to_le_bytes());
    write(&dir.0.join("big.fbmod"), bytes);
    let (m, shots) = read(&dir.0, "big.fbmod", true).unwrap();
    assert_eq!(m.kind, ModKind::Mod);
    assert_eq!(m.icon, None);
    assert_eq!(shots.len(), 2);
}

#[test]
fn reads_a_collection() {
    let dir = Dir::new("collection");
    let manifest = r#"{"link":"https://example.org/pack","title":"Night pack","author":"Crew","version":"2","description":"Two mods","category":"","mods":["neon.fbmod","..\\evil.fbmod","rain.fbmod"],"modVersions":["1.2","..","1"]}"#;
    write(
        &dir.0.join("night.fbcollection"),
        collection(manifest, PNG, &[JPEG, PNG]),
    );
    let (listed, none) = read(&dir.0, "night.fbcollection", false).unwrap();
    assert_eq!((listed.screenshots, none.len()), (2, 0));
    let (m, shots) = read(&dir.0, "night.fbcollection", true).unwrap();
    assert_eq!(m.kind, ModKind::Collection);
    assert_eq!(m.title.as_deref(), Some("Night pack"));
    assert_eq!(m.category.as_deref(), Some("Misc"));
    assert_eq!(m.contains, ["neon.fbmod", "rain.fbmod"]);
    assert!(m.icon.is_some());
    assert_eq!(m.screenshots, 2);
    assert_eq!(shots, vec![JPEG.to_vec(), PNG.to_vec()]);
}

#[test]
fn base64_matches_the_standard_alphabet() {
    assert_eq!(base64(b""), "");
    assert_eq!(base64(b"f"), "Zg==");
    assert_eq!(base64(b"fo"), "Zm8=");
    assert_eq!(base64(b"foo"), "Zm9v");
    assert_eq!(base64(b"foobar"), "Zm9vYmFy");
    assert_eq!(base64(&[0xFB, 0xFF]), "+/8=");
    assert_eq!(data_url(b"plain text"), None);
}

#[test]
fn utc_formats_the_built_time() {
    let t = std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_765_368_000);
    assert_eq!(crate::time::utc(t).as_deref(), Some("2025-12-10T12:00:00Z"));
    assert_eq!(
        crate::time::utc(std::time::UNIX_EPOCH).as_deref(),
        Some("1970-01-01T00:00:00Z")
    );
}

#[test]
fn no_mod_data_is_an_empty_report() {
    let dir = Dir::new("none");
    let r = report(&dir.0, &Sources::default());
    assert!(r.packs.is_empty());
    assert_eq!(r.manager, None);
    assert_eq!(r.library, None);
    assert!(r.mod_data.ends_with("ModData"));
}

#[test]
fn lists_a_built_pack_and_its_mods() {
    let dir = Dir::new("pack");
    let game = game_with_pack(
        &dir.0,
        "Visual",
        &[("Neon Nights", "neon.fbmod"), ("Bad", "../escape.fbmod")],
    );
    let r = report(&game, &Sources::default());
    assert_eq!(r.packs.len(), 1);
    let pack = &r.packs[0];
    assert_eq!(pack.name, "Visual");
    assert_eq!(pack.state, PackState::Ready);
    assert!(pack.built_utc.as_deref().unwrap().ends_with('Z'));
    // Its own files only: the link to the game's Data is not counted.
    let own = layout(1234).len()
        + mods_json(&[("Neon Nights", "neon.fbmod"), ("Bad", "../escape.fbmod")]).len();
    assert_eq!(pack.size_bytes, Some(own as u64));
    // A name listed with a folder keeps only the file name.
    assert_eq!(pack.mods.len(), 2);
    assert_eq!(pack.mods[1].file, "escape.fbmod");
    assert_eq!(pack.mods[0].name.as_deref(), Some("Neon Nights"));
    assert_eq!(pack.mods[0].version.as_deref(), Some("1.0"));
    assert_eq!(pack.mods[0].link, None);
    assert!(pack.mods[0].built);
    assert_eq!(pack.mods[0].enabled, None);
    assert_eq!(pack.changed_since_built, None);
}

#[test]
fn tells_incomplete_and_foreign_packs_apart() {
    let dir = Dir::new("states");
    let game = game_with_pack(&dir.0, "Half", &[]);
    std::fs::remove_file(game.join("ModData/Half/Update/Patch/Data/layout.toc")).unwrap();
    // Being rebuilt: Frosty deletes the list of mods first and keeps the layout.
    let rebuilding = dir.0.join("game/ModData/Rebuilding");
    write(
        &rebuilding.join("Update/Patch/Data/layout.toc"),
        layout(1234),
    );
    link_dir(&game.join("Data"), &rebuilding.join("Data"));
    // Built before the game was updated, and one whose layout cannot be read.
    for (name, bytes) in [
        ("Older", layout(1200)),
        ("Unreadable", b"not a layout".to_vec()),
    ] {
        let pack = dir.0.join("game/ModData").join(name);
        write(&pack.join("Update/Patch/Data/layout.toc"), bytes);
        write(&pack.join("Update/Patch/Data/mods.json"), mods_json(&[]));
        link_dir(&game.join("Data"), &pack.join("Data"));
    }
    // Built for a copy of the game on another drive.
    let elsewhere = dir.0.join("other-copy/Data");
    std::fs::create_dir_all(&elsewhere).unwrap();
    std::fs::create_dir_all(game.join("ModData/Editor")).unwrap();
    link_dir(&elsewhere, &game.join("ModData/Editor/Data"));
    // Its target is gone.
    std::fs::create_dir_all(game.join("ModData/Gone")).unwrap();
    let gone = dir.0.join("Z/Data");
    std::fs::create_dir_all(&gone).unwrap();
    link_dir(&gone, &game.join("ModData/Gone/Data"));
    std::fs::remove_dir_all(dir.0.join("Z")).unwrap();
    let r = report(&game, &Sources::default());
    let state = |name: &str| {
        r.packs
            .iter()
            .find(|p| p.name == name)
            .unwrap()
            .state
            .clone()
    };
    assert_eq!(state("Half"), PackState::Incomplete);
    assert_eq!(state("Rebuilding"), PackState::Incomplete);
    assert_eq!(state("Older"), PackState::Outdated);
    assert_eq!(state("Unreadable"), PackState::Outdated);
    assert_eq!(state("Editor"), PackState::OtherInstall);
    assert_eq!(state("Gone"), PackState::OtherInstall);
    // No list: no mods, and no built time.
    let editor = r.packs.iter().find(|p| p.name == "Editor").unwrap();
    assert!(editor.mods.is_empty());
    assert_eq!(editor.built_utc, None);
}

fn config(game: &Path, packs: &str, custom: Option<&Path>) -> String {
    let custom = custom
        .map(|c| {
            format!(
                r#""CustomModsDirectory": {},"#,
                serde_json::to_string(&c).unwrap()
            )
        })
        .unwrap_or_default();
    format!(
        "\u{feff}{{\"Games\": {{\"NFS16\": {{\"GamePath\": {}, \"BookmarkDb\": \"\", \"Options\": {{}}, \"Packs\": {packs}}}}}, \"GlobalOptions\": {{{custom} \"Theme\": 1}}}}",
        serde_json::to_string(&format!("{}\\", game.display())).unwrap()
    )
}

#[test]
fn frosty_settings_add_switches_changes_and_unbuilt_packs() {
    let dir = Dir::new("settings");
    let game = game_with_pack(&dir.0, "Visual", &[("Neon Nights", "neon.fbmod")]);
    let path = dir.0.join("manager_config.json");
    write(
        &path,
        config(
            &game,
            r#"{"Visual": "neon.fbmod:True|rain.fbmod:True|old.fbmod:False|", "Revival": "revival.fbmod:True"}"#,
            None,
        ),
    );
    let sources = Sources {
        manager_config: Some(path.clone()),
        manager_dir: None,
    };
    let r = report(&game, &sources);
    let manager = r.manager.as_ref().unwrap();
    assert!(manager.same_game);
    assert_eq!(manager.config, path.to_string_lossy());
    let visual = r.packs.iter().find(|p| p.name == "Visual").unwrap();
    let files: Vec<_> = visual
        .mods
        .iter()
        .map(|m| (m.file.as_str(), m.built, m.enabled))
        .collect();
    assert_eq!(
        files,
        [
            ("neon.fbmod", true, Some(true)),
            ("rain.fbmod", false, Some(true)),
            ("old.fbmod", false, Some(false)),
        ]
    );
    // Rain was switched on after the pack was built.
    assert_eq!(visual.changed_since_built, Some(true));
    let revival = r.packs.iter().find(|p| p.name == "Revival").unwrap();
    assert_eq!(revival.state, PackState::NotBuilt);
    assert_eq!(revival.mods[0].enabled, Some(true));

    // Switched back: the pack is current again.
    write(
        &path,
        config(
            &game,
            r#"{"Visual": "neon.fbmod:True|rain.fbmod:False"}"#,
            None,
        ),
    );
    let r = report(&game, &sources);
    assert_eq!(r.packs[0].changed_since_built, Some(false));
}

#[test]
fn settings_for_another_game_folder_are_not_mixed_in() {
    let dir = Dir::new("elsewhere");
    let game = dir.0.join("game");
    std::fs::create_dir_all(game.join("ModData")).unwrap();
    let path = dir.0.join("manager_config.json");
    write(
        &path,
        config(
            &dir.0.join("another"),
            r#"{"Default": "neon.fbmod:True"}"#,
            None,
        ),
    );
    let r = report(
        &game,
        &Sources {
            manager_config: Some(path),
            manager_dir: None,
        },
    );
    assert!(!r.manager.unwrap().same_game);
    assert!(r.packs.is_empty());
}

#[test]
fn finds_the_mods_folder_picked_or_named_in_settings() {
    let dir = Dir::new("library");
    let game = dir.0.join("game");
    std::fs::create_dir_all(&game).unwrap();
    let manager = dir.0.join("FrostyModManager");
    write(&manager.join("Mods/NFS16/neon.fbmod"), neon(5));
    write(&manager.join("Mods/NFS16/neon_01.archive"), [0u8; 4]);
    write(&manager.join("Mods/NFS16/notes.txt"), b"hi");
    let picked = report(
        &game,
        &Sources {
            manager_config: None,
            manager_dir: Some(manager.clone()),
        },
    );
    let library = picked.library.unwrap();
    assert!(library.dir.ends_with("NFS16"));
    assert_eq!(library.mods.len(), 1);
    assert_eq!(library.mods[0].title.as_deref(), Some("Neon Nights"));
    // Listing counts the screenshots without reading them.
    assert_eq!(library.mods[0].screenshots, 2);
    assert!(library.mods[0].icon.is_some());
    assert_eq!(library.mods[0].size_bytes, neon(5).len() as u64 + 4);

    let custom = dir.0.join("MyMods");
    write(&custom.join("NFS16/neon.fbmod"), neon(5));
    let path = dir.0.join("manager_config.json");
    write(&path, config(&game, "{}", Some(&custom)));
    let named = report(
        &game,
        &Sources {
            manager_config: Some(path.clone()),
            manager_dir: None,
        },
    );
    assert_eq!(named.library.unwrap().mods.len(), 1);
    let shots = screenshots(
        &game,
        &Sources {
            manager_config: Some(path),
            manager_dir: None,
        },
        "neon.fbmod",
    )
    .unwrap();
    assert_eq!(shots.len(), 2);
    assert!(shots[0].starts_with("data:image/jpeg;base64,"));
}

#[test]
fn screenshots_refuse_paths() {
    let dir = Dir::new("paths");
    let sources = Sources {
        manager_config: None,
        manager_dir: Some(dir.0.clone()),
    };
    for name in ["../neon.fbmod", "a/b.fbmod", "C:\\x.fbmod", ".."] {
        assert!(screenshots(&dir.0, &sources, name).is_err(), "{name}");
    }
}

#[test]
fn the_play_log_names_the_pack_and_every_mod_with_its_version() {
    let pack = Pack {
        name: "Night Drive".into(),
        state: PackState::Ready,
        path: Some("C:/Games/NFS/ModData/Night Drive".into()),
        built_utc: Some("2026-12-09T21:14:00Z".into()),
        size_bytes: Some(1),
        changed_since_built: Some(false),
        list: ListState::Recorded,
        mods: vec![
            PackMod {
                file: "neon.fbmod".into(),
                name: Some("Neon (as built)".into()),
                version: Some("2.0".into()),
                category: None,
                link: None,
                built: true,
                enabled: Some(true),
            },
            PackMod {
                file: "off.fbmod".into(),
                name: Some("Not built".into()),
                version: None,
                category: None,
                link: None,
                built: false,
                enabled: Some(true),
            },
            PackMod {
                file: "hud.fbmod".into(),
                name: None,
                version: None,
                category: None,
                link: None,
                built: true,
                enabled: None,
            },
        ],
    };
    let (message, detail) = play_log(&pack, None);
    assert_eq!(message, "Mods: Night Drive (2 mods)");
    assert_eq!(
        detail,
        "Neon (as built) 2.0 (neon.fbmod) · hud.fbmod (hud.fbmod) · built 2026-12-09T21:14:00Z · C:/Games/NFS/ModData/Night Drive"
    );
    // Keep the version recorded in the build when the library file is newer.
    let mut file = empty("NEON.fbmod".into(), ModKind::Mod, 1);
    file.title = Some("Neon Nights".into());
    file.version = Some("2.1".into());
    let library = Library {
        dir: "x".into(),
        mods: vec![file],
    };
    let (_, detail) = play_log(&pack, Some(&library));
    assert!(
        detail.starts_with("Neon Nights 2.0 (neon.fbmod) · "),
        "{detail}"
    );
    // One mod reads "1 mod".
    let mut one = pack.clone();
    one.mods.truncate(1);
    assert!(play_log(&one, None).0.ends_with("(1 mod)"));
}

#[test]
fn a_pack_says_whether_it_has_a_mod_list_and_keeps_listed_file_names() {
    let dir = Dir::new("lists");
    // A mod kept in a subfolder of Frosty's mods folder is listed with it.
    let game = game_with_pack(
        &dir.0,
        "Built",
        &[("Neon", "Visuals\\neon.fbmod"), ("Rain", "more/rain.fbmod")],
    );
    let r = report(&game, &Sources::default());
    let built = &r.packs[0];
    assert_eq!(built.list, ListState::Recorded);
    let files: Vec<_> = built.mods.iter().map(|m| m.file.as_str()).collect();
    assert_eq!(files, ["neon.fbmod", "rain.fbmod"]);

    // Frosty Editor's test launch: no list.
    std::fs::create_dir_all(game.join("ModData/Editor/Update/Patch/Data")).unwrap();
    // A damaged list.
    write(
        &game.join("ModData/Broken/Update/Patch/Data/mods.json"),
        b"{not json",
    );
    let r = report(&game, &Sources::default());
    let list = |name: &str| r.packs.iter().find(|p| p.name == name).unwrap().list;
    assert_eq!(list("Editor"), ListState::Missing);
    assert_eq!(list("Broken"), ListState::Unreadable);
}

#[test]
fn snake_case_manifest_matches_frostys_pack_settings() {
    let dir = Dir::new("snake-case");
    let game = game_with_pack(&dir.0, "Built", &[]);
    let manifest = game.join("ModData/Built/Update/Patch/Data/mods.json");
    write(&manifest, br#"[{"file_name":"unite.fbmod","name":"UNITE","version":"2.0","category":"Visuals","link":"https://example.com"},{"file_name":"handling.fbmod"}]"#);
    let config_file = dir.0.join("manager_config.json");
    write(
        &config_file,
        config(
            &game,
            r#"{"Built":"unite.fbmod:True|handling.fbmod:True"}"#,
            None,
        ),
    );
    let sources = Sources {
        manager_config: Some(config_file),
        ..Default::default()
    };
    let pack = &report(&game, &sources).packs[0];
    assert_eq!(pack.changed_since_built, Some(false));
    assert_eq!(pack.mods.len(), 2);
    assert!(pack.mods.iter().all(|m| m.built && m.enabled == Some(true)));
    let first = &pack.mods[0];
    assert_eq!(first.name.as_deref(), Some("UNITE"));
    assert_eq!(first.version.as_deref(), Some("2.0"));
    assert_eq!(first.category.as_deref(), Some("Visuals"));
    assert_eq!(first.link.as_deref(), Some("https://example.com"));
    write(
        &manifest,
        br#"[{"file_name":"unite.fbmod"},{"unknown":"handling.fbmod"}]"#,
    );
    let pack = &report(&game, &sources).packs[0];
    assert_eq!(pack.list, ListState::Unreadable);
    assert_eq!(pack.changed_since_built, None);
    assert!(play_log(pack, None).0.contains("mod count unavailable"));
    write(&manifest, "[]");
    let pack = &report(&game, &sources).packs[0];
    assert_eq!(pack.list, ListState::Recorded);
    assert_eq!(pack.changed_since_built, Some(true));
    assert!(play_log(pack, None).0.ends_with("(0 mods)"));
}
