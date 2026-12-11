// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! The game's Frosty mods, as far as files on this PC tell. Everything here
//! is only read; nothing is applied, moved or deleted.
//!
//! Frosty Mod Manager builds each pack of mods into `<game>\ModData\<pack>`:
//! `Data` links to the game's own `Data`, `Update\Patch\Data` holds the
//! rebuilt containers and `mods.json` there lists the mods it was built from.
//! It writes `mods.json` last and deletes it first whenever it rebuilds the
//! pack, and rebuilds a pack whose `layout.toc` "head" differs from the
//! game's own (the game was updated since). The game plays a pack when it is
//! started with `-dataPath` pointing there.
//!
//! Two more places add detail when they exist. Frosty Mod Manager's settings
//! (`%LOCALAPPDATA%\Frosty\manager_config.json`) say which mods each pack has
//! switched on now, so a pack whose list changed since it was built can be
//! told apart. Its mods folder (`<manager>\Mods\NFS16`, or the custom one its
//! settings name) holds the `.fbmod` and `.fbcollection` files, whose
//! headers carry the author, description, link, icon and screenshots.

use serde::Serialize;
use std::collections::BTreeMap;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

/// Frosty's name for this game, in its settings and mod headers.
pub const PROFILE: &str = "NFS16";
/// Where Frosty Mod Manager builds packs, inside the game folder.
const MOD_DATA: &str = "ModData";
/// A built pack's own containers.
const PATCH: &str = "Update/Patch/Data";
/// `.fbmod`: "FROSTY", 0x00, 0x01.
const FBMOD_MAGIC: u64 = 0x0100_5954_534F_5246;
/// The newest `.fbmod` layout Frosty Mod Manager 1.0.6 writes.
const FBMOD_VERSION: u32 = 5;
/// `.fbcollection`: "LOCF".
const COLLECTION_MAGIC: u32 = 0x4643_4F4C;

/// No pack list, settings file or header text this launcher reads is larger.
const MAX_TEXT_BYTES: u64 = 1 << 20;
/// One header string. Descriptions are a few paragraphs.
const MAX_STRING_BYTES: usize = 64 * 1024;
/// An icon or screenshot larger than this is not shown.
const MAX_IMAGE_BYTES: u64 = 8 << 20;
/// Files looked at in the mods folder and packs looked at in `ModData`.
const MAX_ENTRIES: usize = 2000;

/// Everything shown in the game's Mods section.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct ModsReport {
    /// `<game>\ModData`, whether or not it exists.
    pub mod_data: String,
    /// Built packs first (by name), then packs only Frosty's settings name.
    pub packs: Vec<Pack>,
    /// Frosty Mod Manager's settings for this game, when found.
    pub manager: Option<Manager>,
    /// The mod files found, when a mods folder is known.
    pub library: Option<Library>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum PackState {
    /// Built from this game's files and complete.
    Ready,
    /// The folder exists but its containers are missing: Frosty stopped
    /// before it finished, or the pack was emptied.
    Incomplete,
    /// Its `Data` does not lead to this game's `Data`: built for another
    /// copy of the game, or that copy moved.
    OtherInstall,
    /// Built for an earlier version of the game, which was updated since
    /// (or which version it was built for cannot be told).
    Outdated,
    /// Frosty's settings name the pack, but it was never built here.
    NotBuilt,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Pack {
    pub name: String,
    pub state: PackState,
    /// `<game>\ModData\<name>`.
    pub path: Option<String>,
    /// When the pack was last built (its `mods.json`), UTC, RFC 3339.
    pub built_utc: Option<String>,
    /// Bytes Frosty wrote into the pack, not counting links to the game.
    pub size_bytes: Option<u64>,
    /// The mods, in load order: as built when the pack has a list, else as
    /// Frosty's settings have them.
    pub mods: Vec<PackMod>,
    /// The mods switched on in Frosty's settings differ from the ones the
    /// pack was built with. `None` when either side is unknown.
    pub changed_since_built: Option<bool>,
    /// Whether the pack has the mod list Frosty Mod Manager writes when it
    /// finishes a build (`Update\Patch\Data\mods.json`).
    pub list: ListState,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ListState {
    /// Read: `mods` holds what the pack was built with.
    Recorded,
    /// No list: a pack Frosty Editor's test launch made, or a build that did
    /// not finish.
    Missing,
    /// A list that could not be read (damaged, too large, not a list).
    Unreadable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PackMod {
    /// The mod's file name in Frosty's mods folder.
    pub file: String,
    /// Title, version, category and link as the pack recorded them.
    pub name: Option<String>,
    pub version: Option<String>,
    pub category: Option<String>,
    pub link: Option<String>,
    /// In the built pack.
    pub built: bool,
    /// Switched on in Frosty's settings; `None` when they don't list it.
    pub enabled: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Manager {
    /// The settings file read.
    pub config: String,
    /// The game folder Frosty has for this game.
    pub game_path: Option<String>,
    /// Frosty's game folder is this one.
    pub same_game: bool,
    /// Frosty's own mods folder, from its settings, when it set one.
    pub custom_mods_dir: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Library {
    /// The folder the files were found in.
    pub dir: String,
    pub mods: Vec<ModFile>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ModKind {
    Mod,
    Collection,
    /// An older `.fbmod` layout whose details this launcher does not read.
    Legacy,
    /// Made for another game.
    OtherGame,
    Unreadable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ModFile {
    pub file: String,
    pub kind: ModKind,
    pub title: Option<String>,
    pub author: Option<String>,
    pub version: Option<String>,
    pub category: Option<String>,
    pub description: Option<String>,
    pub link: Option<String>,
    /// The icon as a `data:` address the window shows directly.
    pub icon: Option<String>,
    pub screenshots: usize,
    /// The mod file and its `_NN.archive` files together.
    pub size_bytes: u64,
    /// `.fbmod` layout version.
    pub format: Option<u32>,
    /// The game version the mod was made against (Frosty's head number).
    pub game_version: Option<i32>,
    /// The game a mod for another game names.
    pub profile: Option<String>,
    /// A collection's mods, by file name.
    pub contains: Vec<String>,
}

// ---------------------------------------------------------------------------
// Reading

fn read_text(path: &Path) -> Option<String> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() > MAX_TEXT_BYTES {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    // Frosty writes JSON with a byte-order mark.
    let text = String::from_utf8_lossy(&bytes).into_owned();
    Some(text.trim_start_matches('\u{feff}').to_owned())
}

/// A file name from a settings or pack file, never a path.
fn plain_name(name: &str) -> bool {
    !name.is_empty()
        && name != "."
        && name != ".."
        && !name.contains(['/', '\\', ':'])
        && !name.contains('\0')
}

/// Text that is not blank.
fn some_text(value: Option<&serde_json::Value>) -> Option<String> {
    value
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
}

/// A Windows path as written in settings, compared case-insensitively and
/// without a trailing separator.
fn same_folder(a: &Path, b: &str) -> bool {
    let norm = |s: &str| {
        s.replace('\\', "/")
            .trim_end_matches('/')
            .to_ascii_lowercase()
    };
    if norm(&a.to_string_lossy()) == norm(b) {
        return true;
    }
    match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

fn utc(time: std::time::SystemTime) -> Option<String> {
    let secs = time.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs() as i64;
    let (days, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
    // Civil date from days since 1970-01-01 (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    Some(format!(
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z",
        rem / 3600,
        rem / 60 % 60,
        rem % 60
    ))
}

/// Bytes of the regular files under `dir`, not following links.
fn own_size(dir: &Path, budget: &mut usize) -> u64 {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return 0;
    };
    let mut total = 0;
    for entry in entries.flatten() {
        if *budget == 0 {
            break;
        }
        *budget -= 1;
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            total += own_size(&entry.path(), budget);
        } else if kind.is_file() {
            total += entry.metadata().map(|m| m.len()).unwrap_or(0);
        }
    }
    total
}

/// A pack's `mods.json`: whether there is one, and its entries. An entry's
/// file is kept by its name; one listed with a folder (a mod kept in a
/// subfolder of Frosty's mods folder) keeps the part after the last slash.
fn pack_list(pack: &Path) -> (ListState, Vec<PackMod>) {
    let path = pack.join(PATCH).join("mods.json");
    if !path.exists() {
        return (ListState::Missing, Vec::new());
    }
    let Some(list) = read_text(&path)
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|value| value.as_array().cloned())
    else {
        return (ListState::Unreadable, Vec::new());
    };
    let mods = list
        .iter()
        .filter_map(|item| {
            let listed = some_text(item.get("FileName"))?;
            let file = listed.rsplit(['/', '\\']).next()?.to_owned();
            plain_name(&file).then(|| PackMod {
                file,
                name: some_text(item.get("Name")),
                version: some_text(item.get("Version")),
                category: some_text(item.get("Category")),
                link: some_text(item.get("Link")),
                built: true,
                enabled: None,
            })
        })
        .collect();
    (ListState::Recorded, mods)
}

/// The "head" of the patch layout under `root` (`Update\Patch\Data\layout.toc`):
/// the game version a patch is for. `None` when it is missing or unreadable.
fn patch_head(root: &Path) -> Option<i64> {
    let path = root.join(PATCH).join("layout.toc");
    if std::fs::metadata(&path).ok()?.len() > MAX_LAYOUT_BYTES {
        return None;
    }
    layout_head(&std::fs::read(path).ok()?)
}

/// The largest patch layout read; a real one is a few hundred kilobytes.
const MAX_LAYOUT_BYTES: u64 = 16 << 20;

/// The root object's "head" in a DbObject container, as Frosty reads it:
/// an `00 D1 CE` header with the body in clear (`03`) or XORed with the
/// header's key (`00`, `01`), or no header at all.
fn layout_head(data: &[u8]) -> Option<i64> {
    const HEADER: usize = 0x22C;
    const KEY_AT: usize = 0x128;
    const KEY_BYTES: usize = 260;
    const KEY_MODULUS: usize = 257;
    let body: std::borrow::Cow<[u8]> = match data.get(..4)? {
        [0x00, 0xD1, 0xCE, 0x03] => data.get(HEADER..)?.into(),
        [0x00, 0xD1, 0xCE, variant @ (0x00 | 0x01)] => {
            let mask = if *variant == 0x01 { 0x7B } else { 0x00 };
            let key: Vec<u8> = data
                .get(KEY_AT..KEY_AT + KEY_BYTES)?
                .iter()
                .map(|k| k ^ mask)
                .collect();
            data.get(HEADER..)?
                .iter()
                .enumerate()
                .map(|(i, byte)| byte ^ key[i % KEY_MODULUS])
                .collect::<Vec<u8>>()
                .into()
        }
        _ => data.into(),
    };
    let mut at = 0usize;
    let byte = |at: &mut usize| -> Option<u8> {
        let b = *body.get(*at)?;
        *at += 1;
        Some(b)
    };
    let leb = |at: &mut usize| -> Option<usize> {
        let mut value = 0usize;
        for shift in (0..64).step_by(7) {
            let b = byte(at)?;
            value |= usize::from(b & 0x7F).checked_shl(shift)?;
            if b & 0x80 == 0 {
                return Some(value);
            }
        }
        None
    };
    // The root: an unnamed object.
    let tag = byte(&mut at)?;
    if tag & 0x1F != 2 || tag & 0x80 == 0 {
        return None;
    }
    let end = at.checked_add(leb(&mut at)?)?.min(body.len());
    while at < end {
        let tag = byte(&mut at)?;
        let kind = tag & 0x1F;
        if kind == 0 {
            return None;
        }
        let name = if tag & 0x80 == 0 {
            let len = body.get(at..)?.iter().position(|b| *b == 0)?;
            let name = body.get(at..at + len)?;
            at += len + 1;
            name
        } else {
            &[][..]
        };
        let fixed = |n: usize, at: &mut usize| -> Option<&[u8]> {
            let bytes = body.get(*at..*at + n)?;
            *at += n;
            Some(bytes)
        };
        match kind {
            8 => {
                let value = i32::from_le_bytes(fixed(4, &mut at)?.try_into().ok()?);
                if name == b"head" {
                    return Some(i64::from(value));
                }
            }
            9 => {
                let value = i64::from_le_bytes(fixed(8, &mut at)?.try_into().ok()?);
                if name == b"head" {
                    return Some(value);
                }
            }
            1 | 2 | 7 | 19 => {
                let size = leb(&mut at)?;
                fixed(size, &mut at)?;
            }
            6 => {
                fixed(1, &mut at)?;
            }
            11 => {
                fixed(4, &mut at)?;
            }
            12 => {
                fixed(8, &mut at)?;
            }
            15 => {
                fixed(16, &mut at)?;
            }
            16 => {
                fixed(20, &mut at)?;
            }
            _ => return None,
        }
    }
    None
}

fn pack_state(game: &Path, pack: &Path) -> PackState {
    let ours = std::fs::canonicalize(game.join("Data"));
    let theirs = std::fs::canonicalize(pack.join("Data"));
    match (ours, theirs) {
        (Ok(a), Ok(b)) if a == b => {}
        _ => return PackState::OtherInstall,
    }
    // Frosty Mod Manager's own record that it finished: written last, and
    // deleted first whenever it rebuilds the pack.
    let patch = pack.join(PATCH);
    if !patch.join("mods.json").is_file() || !patch.join("layout.toc").is_file() {
        return PackState::Incomplete;
    }
    match (patch_head(game), patch_head(pack)) {
        (Some(installed), Some(built)) if installed == built => PackState::Ready,
        _ => PackState::Outdated,
    }
}

fn built_packs(game: &Path) -> Vec<Pack> {
    let root = game.join(MOD_DATA);
    let Ok(entries) = std::fs::read_dir(&root) else {
        return Vec::new();
    };
    let mut packs: Vec<Pack> = entries
        .flatten()
        .take(MAX_ENTRIES)
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .filter_map(|e| {
            let name = e.file_name().to_str()?.to_owned();
            let path = e.path();
            let list_file = path.join(PATCH).join("mods.json");
            let (list, mods) = pack_list(&path);
            let mut budget = 50_000;
            Some(Pack {
                state: pack_state(game, &path),
                built_utc: std::fs::metadata(&list_file)
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(utc),
                size_bytes: Some(own_size(&path, &mut budget)),
                mods,
                changed_since_built: None,
                list,
                path: Some(path.to_string_lossy().into_owned()),
                name,
            })
        })
        .collect();
    packs.sort_by_key(|p| p.name.to_lowercase());
    packs
}

/// Frosty Mod Manager's settings for this game: its packs (name → the mods
/// in order with their switch) and what is known about it.
struct Settings {
    manager: Manager,
    packs: BTreeMap<String, Vec<(String, bool)>>,
}

fn manager_settings(config: &Path, game: &Path) -> Option<Settings> {
    let text = read_text(config)?;
    let value: serde_json::Value = serde_json::from_str(&text).ok()?;
    let games = value.get("Games")?.as_object()?;
    let entry = games
        .iter()
        .find(|(name, _)| name.eq_ignore_ascii_case(PROFILE))
        .map(|(_, v)| v)?;
    let game_path = some_text(entry.get("GamePath"));
    let same_game = game_path
        .as_deref()
        .is_some_and(|path| same_folder(game, path));
    let custom = value
        .get("GlobalOptions")
        .and_then(|o| some_text(o.get("CustomModsDirectory")));
    let mut packs = BTreeMap::new();
    if let Some(list) = entry.get("Packs").and_then(|p| p.as_object()) {
        for (name, mods) in list {
            let mods = mods
                .as_str()
                .unwrap_or_default()
                .split('|')
                .filter_map(|pair| {
                    let (file, on) = pair.rsplit_once(':')?;
                    plain_name(file).then(|| (file.to_owned(), on.eq_ignore_ascii_case("true")))
                })
                .collect();
            packs.insert(name.clone(), mods);
        }
    }
    Some(Settings {
        manager: Manager {
            config: config.to_string_lossy().into_owned(),
            game_path,
            same_game,
            custom_mods_dir: custom,
        },
        packs,
    })
}

/// Joins Frosty's current switches into the built packs, and adds the packs
/// it names that were never built.
fn merge(packs: &mut Vec<Pack>, configured: &BTreeMap<String, Vec<(String, bool)>>) {
    for (name, mods) in configured {
        let built = packs.iter_mut().find(|p| p.name.eq_ignore_ascii_case(name));
        match built {
            Some(pack) => {
                for (file, on) in mods {
                    match pack
                        .mods
                        .iter_mut()
                        .find(|m| m.file.eq_ignore_ascii_case(file))
                    {
                        Some(m) => m.enabled = Some(*on),
                        None => pack.mods.push(PackMod {
                            file: file.clone(),
                            name: None,
                            version: None,
                            category: None,
                            link: None,
                            built: false,
                            enabled: Some(*on),
                        }),
                    }
                }
                // Frosty builds the switched-on mods, in this order.
                let wanted: Vec<String> = mods
                    .iter()
                    .filter(|(_, on)| *on)
                    .map(|(f, _)| f.to_lowercase())
                    .collect();
                let had: Vec<String> = pack
                    .mods
                    .iter()
                    .filter(|m| m.built)
                    .map(|m| m.file.to_lowercase())
                    .collect();
                if pack.built_utc.is_some() {
                    pack.changed_since_built = Some(wanted != had);
                }
            }
            None => packs.push(Pack {
                name: name.clone(),
                state: PackState::NotBuilt,
                path: None,
                built_utc: None,
                size_bytes: None,
                mods: mods
                    .iter()
                    .map(|(file, on)| PackMod {
                        file: file.clone(),
                        name: None,
                        version: None,
                        category: None,
                        link: None,
                        built: false,
                        enabled: Some(*on),
                    })
                    .collect(),
                changed_since_built: None,
                list: ListState::Missing,
            }),
        }
    }
}

// ---------------------------------------------------------------------------
// Mod file headers

struct Reader<R> {
    inner: R,
    len: u64,
}

impl<R: Read + Seek> Reader<R> {
    fn new(mut inner: R) -> Option<Self> {
        let len = inner.seek(SeekFrom::End(0)).ok()?;
        inner.seek(SeekFrom::Start(0)).ok()?;
        Some(Self { inner, len })
    }
    fn bytes<const N: usize>(&mut self) -> Option<[u8; N]> {
        let mut out = [0; N];
        self.inner.read_exact(&mut out).ok()?;
        Some(out)
    }
    fn u8(&mut self) -> Option<u8> {
        Some(self.bytes::<1>()?[0])
    }
    fn u32(&mut self) -> Option<u32> {
        Some(u32::from_le_bytes(self.bytes()?))
    }
    fn i32(&mut self) -> Option<i32> {
        Some(i32::from_le_bytes(self.bytes()?))
    }
    fn u64(&mut self) -> Option<u64> {
        Some(u64::from_le_bytes(self.bytes()?))
    }
    fn i64(&mut self) -> Option<i64> {
        Some(i64::from_le_bytes(self.bytes()?))
    }
    fn skip(&mut self, n: i64) -> Option<()> {
        self.inner.seek(SeekFrom::Current(n)).ok().map(|_| ())
    }
    fn seek(&mut self, at: u64) -> Option<()> {
        (at <= self.len).then_some(())?;
        self.inner.seek(SeekFrom::Start(at)).ok().map(|_| ())
    }
    /// Frosty writes one byte per character.
    fn latin1(bytes: &[u8]) -> String {
        bytes.iter().map(|&b| b as char).collect()
    }
    fn sized(&mut self, n: usize) -> Option<String> {
        let mut buf = vec![0; n];
        self.inner.read_exact(&mut buf).ok()?;
        buf.retain(|&b| b != 0);
        Some(Self::latin1(&buf))
    }
    fn cstring(&mut self) -> Option<String> {
        let mut buf = Vec::new();
        loop {
            let b = self.u8()?;
            if b == 0 {
                return Some(Self::latin1(&buf));
            }
            if buf.len() >= MAX_STRING_BYTES {
                return None;
            }
            buf.push(b);
        }
    }
    /// A picture of `size` bytes at `at` fits in the file and is not too large.
    fn fits(&self, at: u64, size: u64) -> bool {
        size != 0
            && size <= MAX_IMAGE_BYTES
            && at.checked_add(size).is_some_and(|end| end <= self.len)
    }
    fn blob(&mut self, at: u64, size: u64) -> Option<Vec<u8>> {
        if !self.fits(at, size) {
            return None;
        }
        self.seek(at)?;
        let mut out = vec![0; size as usize];
        self.inner.read_exact(&mut out).ok()?;
        Some(out)
    }
}

fn text(s: String) -> Option<String> {
    let s = s.trim().to_owned();
    (!s.is_empty()).then_some(s)
}

/// A picture's file bytes as a `data:` address, when they are a PNG, JPEG,
/// BMP or GIF.
pub fn data_url(bytes: &[u8]) -> Option<String> {
    let mime = if bytes.starts_with(b"\x89PNG") {
        "image/png"
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"BM") {
        "image/bmp"
    } else if bytes.starts_with(b"GIF8") {
        "image/gif"
    } else {
        return None;
    };
    Some(format!("data:{mime};base64,{}", base64(bytes)))
}

fn base64(bytes: &[u8]) -> String {
    const ABC: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (u32::from(chunk[0]) << 16)
            | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8)
            | u32::from(*chunk.get(2).unwrap_or(&0));
        for i in 0..4 {
            if i <= chunk.len() {
                out.push(ABC[(n >> (18 - 6 * i)) as usize & 63] as char);
            } else {
                out.push('=');
            }
        }
    }
    out
}

fn empty(file: String, kind: ModKind, size_bytes: u64) -> ModFile {
    ModFile {
        file,
        kind,
        title: None,
        author: None,
        version: None,
        category: None,
        description: None,
        link: None,
        icon: None,
        screenshots: 0,
        size_bytes,
        format: None,
        game_version: None,
        profile: None,
        contains: Vec::new(),
    }
}

/// The pictures stored first in an `.fbmod`: the icon, then up to four
/// screenshots. Their records come before any of the mod's game data.
/// Screenshots are read only when `shots` is set; otherwise one that is
/// there is an empty buffer, so it can be counted.
fn fbmod_pictures<R: Read + Seek>(
    r: &mut Reader<R>,
    version: u32,
    data: u64,
    count: u64,
    shots: bool,
) -> Vec<Option<Vec<u8>>> {
    let mut pictures = Vec::new();
    let Some(records) = r.i32() else {
        return pictures;
    };
    let mut indices = Vec::new();
    for _ in 0..records.clamp(0, 5) {
        // Type 0 is an embedded picture; anything else is game data.
        if r.u8() != Some(0) {
            break;
        }
        let Some(index) = r.i32() else { break };
        if (version > 3 || index != -1) && r.cstring().is_none() {
            break;
        }
        if index != -1 {
            // SHA-1, size, flags, handler, then user data from version 3.
            if r.skip(20 + 8 + 1 + 4).is_none() || (version >= 3 && r.cstring().is_none()) {
                break;
            }
        }
        if version <= 3 && index != -1 {
            let Some(n) = r.i32() else { break };
            if r.skip(i64::from(n.max(0)) * 4).is_none() {
                break;
            }
        }
        if version > 3 || index != -1 {
            let Some(n) = r.i32() else { break };
            if r.skip(i64::from(n.max(0)) * 4).is_none() {
                break;
            }
        }
        indices.push(index);
    }
    for (n, index) in indices.into_iter().enumerate() {
        let picture = (|| {
            let index = u64::try_from(index).ok().filter(|i| *i < count)?;
            r.seek(data.checked_add(index * 16)?)?;
            let offset = u64::try_from(r.i64()?).ok()?;
            let size = u64::try_from(r.i64()?).ok()?;
            let at = data.checked_add(count * 16)?.checked_add(offset)?;
            if n > 0 && !shots {
                return r.fits(at, size).then(Vec::new);
            }
            r.blob(at, size)
        })();
        pictures.push(picture);
    }
    pictures
}

/// Reads an `.fbmod` header, and its pictures when `pictures` is set.
fn read_fbmod(path: &Path, file: String, size: u64, pictures: bool) -> (ModFile, Vec<Vec<u8>>) {
    let fail = |kind| (empty(file.clone(), kind, size), Vec::new());
    let Some(mut r) = std::fs::File::open(path).ok().and_then(Reader::new) else {
        return fail(ModKind::Unreadable);
    };
    match r.u64() {
        Some(FBMOD_MAGIC) => {}
        // Older mods start with Frosty's database format, or "FBMOD".
        Some(_) => return fail(ModKind::Legacy),
        None => return fail(ModKind::Unreadable),
    }
    let parsed = (|| {
        let version = r.u32()?;
        if version == 0 || version > FBMOD_VERSION {
            return None;
        }
        let data = u64::try_from(r.i64()?).ok()?;
        let count = u64::try_from(r.i32()?).ok()?;
        let len = r.u8()? as usize;
        let profile = r.sized(len)?;
        let game_version = r.i32()?;
        let title = r.cstring()?;
        let author = r.cstring()?;
        let category = r.cstring()?;
        let mod_version = r.cstring()?;
        let description = r.cstring()?;
        let link = if version >= 5 {
            r.cstring()?
        } else {
            String::new()
        };
        let mut out = empty(file.clone(), ModKind::Mod, size);
        out.format = Some(version);
        if !profile.eq_ignore_ascii_case(PROFILE) {
            out.kind = ModKind::OtherGame;
        }
        out.profile = Some(profile);
        out.game_version = Some(game_version);
        out.title = text(title);
        out.author = text(author);
        out.category = text(category).or(Some("Misc".into()));
        out.version = text(mod_version);
        out.description = text(description);
        out.link = text(link);
        let found = fbmod_pictures(&mut r, version, data, count, pictures);
        let icon = found.first().cloned().flatten();
        let shots: Vec<Vec<u8>> = found.into_iter().skip(1).flatten().collect();
        out.icon = icon.as_deref().and_then(data_url);
        out.screenshots = shots.len();
        Some((out, if pictures { shots } else { Vec::new() }))
    })();
    parsed.unwrap_or_else(|| fail(ModKind::Unreadable))
}

/// Reads an `.fbcollection` header, and its screenshots when `pictures` is set.
fn read_collection(
    path: &Path,
    file: String,
    size: u64,
    pictures: bool,
) -> (ModFile, Vec<Vec<u8>>) {
    let parsed = (|| {
        let mut r = Reader::new(std::fs::File::open(path).ok()?)?;
        if r.u32()? != COLLECTION_MAGIC {
            return None;
        }
        let _version = r.u32()?;
        let manifest_at = u64::from(r.u32()?);
        let manifest_size = u64::try_from(r.i32()?).ok()?;
        let icon_at = u64::from(r.u32()?);
        let icon_size = u64::try_from(r.i32()?).ok()?;
        let shots_at = u64::from(r.u32()?);
        if manifest_size > MAX_TEXT_BYTES {
            return None;
        }
        r.seek(manifest_at)?;
        let manifest = r.sized(manifest_size as usize)?;
        let manifest: serde_json::Value = serde_json::from_str(&manifest).ok()?;
        let mut out = empty(file.clone(), ModKind::Collection, size);
        out.title = some_text(manifest.get("title"));
        out.author = some_text(manifest.get("author"));
        out.version = some_text(manifest.get("version"));
        out.category = some_text(manifest.get("category")).or(Some("Misc".into()));
        out.description = some_text(manifest.get("description"));
        out.link = some_text(manifest.get("link"));
        out.contains = manifest
            .get("mods")
            .and_then(|m| m.as_array())
            .map(|m| {
                m.iter()
                    .filter_map(|v| v.as_str())
                    .filter(|s| plain_name(s))
                    .map(str::to_owned)
                    .collect()
            })
            .unwrap_or_default();
        out.icon = r.blob(icon_at, icon_size).as_deref().and_then(data_url);
        let mut shots = Vec::new();
        if r.seek(shots_at).is_some()
            && let Some(n) = r.i32()
        {
            let mut at = shots_at + 4;
            for _ in 0..n.clamp(0, 8) {
                let Some(size) = r.i32().and_then(|s| u64::try_from(s).ok()) else {
                    break;
                };
                if !pictures {
                    if r.fits(at + 4, size) {
                        shots.push(Vec::new());
                    }
                } else if let Some(bytes) = r.blob(at + 4, size) {
                    shots.push(bytes);
                }
                at += 4 + size;
                if r.seek(at).is_none() {
                    break;
                }
            }
        }
        out.screenshots = shots.len();
        Some((out, if pictures { shots } else { Vec::new() }))
    })();
    parsed.unwrap_or_else(|| (empty(file, ModKind::Unreadable, size), Vec::new()))
}

/// The regular files in a mods folder: lower-case name and size.
fn listing(dir: &Path) -> Option<Vec<(String, String, u64)>> {
    Some(
        std::fs::read_dir(dir)
            .ok()?
            .flatten()
            .take(MAX_ENTRIES)
            .filter_map(|e| {
                let meta = e.metadata().ok().filter(|m| m.is_file())?;
                let name = e.file_name().to_str()?.to_owned();
                Some((name.to_ascii_lowercase(), name, meta.len()))
            })
            .collect(),
    )
}

/// Reads one mod file of `dir`, given the folder's `listing`.
fn read_mod(
    dir: &Path,
    file: &str,
    pictures: bool,
    listing: &[(String, String, u64)],
) -> Option<(ModFile, Vec<Vec<u8>>)> {
    let lower = file.to_ascii_lowercase();
    let (_, _, len) = listing.iter().find(|(l, _, _)| *l == lower)?;
    let path = dir.join(file);
    if let Some(stem) = lower.strip_suffix(".fbmod") {
        // A mod's data continues in `<name>_01.archive` and so on.
        let prefix = format!("{stem}_");
        let archives: u64 = listing
            .iter()
            .filter(|(l, _, _)| l.starts_with(&prefix) && l.ends_with(".archive"))
            .map(|(_, _, n)| n)
            .sum();
        Some(read_fbmod(&path, file.to_owned(), len + archives, pictures))
    } else if lower.ends_with(".fbcollection") {
        Some(read_collection(&path, file.to_owned(), *len, pictures))
    } else {
        None
    }
}

fn library(dir: &Path) -> Option<Library> {
    let listing = listing(dir)?;
    let mut mods: Vec<ModFile> = listing
        .iter()
        .filter_map(|(_, name, _)| read_mod(dir, name, false, &listing).map(|(m, _)| m))
        .collect();
    mods.sort_by_key(|m| {
        m.title
            .clone()
            .unwrap_or_else(|| m.file.clone())
            .to_lowercase()
    });
    Some(Library {
        dir: dir.to_string_lossy().into_owned(),
        mods,
    })
}

// ---------------------------------------------------------------------------
// The report

/// Where to look besides the game folder.
#[derive(Debug, Clone, Default)]
pub struct Sources {
    /// Frosty Mod Manager's settings file.
    pub manager_config: Option<PathBuf>,
    /// The Frosty Mod Manager folder the player picked.
    pub manager_dir: Option<PathBuf>,
}

impl Sources {
    /// This PC's: Frosty's settings under `%LOCALAPPDATA%`, and the folder
    /// the player picked.
    pub fn this_pc(manager_dir: Option<PathBuf>) -> Self {
        Self {
            manager_config: std::env::var_os("LOCALAPPDATA")
                .map(|d| PathBuf::from(d).join("Frosty").join("manager_config.json")),
            manager_dir,
        }
    }
}

/// The mods folder: the picked Frosty folder's `Mods\NFS16`, else the
/// custom one Frosty's settings name.
fn mods_dir(sources: &Sources, manager: Option<&Manager>) -> Option<PathBuf> {
    let picked = sources
        .manager_dir
        .as_ref()
        .map(|d| d.join("Mods").join(PROFILE))
        .filter(|d| d.is_dir());
    picked.or_else(|| {
        manager
            .and_then(|m| m.custom_mods_dir.as_ref())
            .map(|d| PathBuf::from(d).join(PROFILE))
            .filter(|d| d.is_dir())
    })
}

pub fn report(game: &Path, sources: &Sources) -> ModsReport {
    let mut packs = built_packs(game);
    let settings = sources
        .manager_config
        .as_deref()
        .and_then(|c| manager_settings(c, game));
    if let Some(settings) = &settings
        && settings.manager.same_game
    {
        merge(&mut packs, &settings.packs);
    }
    let manager = settings.map(|s| s.manager);
    let library = mods_dir(sources, manager.as_ref()).and_then(|d| library(&d));
    ModsReport {
        mod_data: game.join(MOD_DATA).to_string_lossy().into_owned(),
        packs,
        manager,
        library,
    }
}

/// One mod's screenshots, as `data:` addresses.
pub fn screenshots(game: &Path, sources: &Sources, file: &str) -> Result<Vec<String>, String> {
    if !plain_name(file) {
        return Err("Not a mod file name".into());
    }
    let settings = sources
        .manager_config
        .as_deref()
        .and_then(|c| manager_settings(c, game));
    let dir = mods_dir(sources, settings.as_ref().map(|s| &s.manager))
        .ok_or_else(|| "No Frosty mods folder found".to_string())?;
    let listing = listing(&dir).unwrap_or_default();
    let (_, shots) =
        read_mod(&dir, file, true, &listing).ok_or_else(|| "Mod file not found".to_string())?;
    Ok(shots.iter().filter_map(|b| data_url(b)).collect())
}

/// The launcher log's line for a game started with `pack`: a message naming
/// the pack and how many mods it plays, and the detail: each built mod in
/// load order with its version and file (the title and version from the mod
/// file when the mods folder is known, else as the pack recorded them),
/// when the pack was built and where it is.
pub fn play_log(pack: &Pack, library: Option<&Library>) -> (String, String) {
    let built: Vec<&PackMod> = pack.mods.iter().filter(|m| m.built).collect();
    let message = format!(
        "Mods: the game starts with the {} pack ({} {})",
        pack.name,
        built.len(),
        if built.len() == 1 { "mod" } else { "mods" }
    );
    let mut parts: Vec<String> = built
        .iter()
        .map(|entry| {
            let file = library.and_then(|l| {
                l.mods
                    .iter()
                    .find(|m| m.file.eq_ignore_ascii_case(&entry.file))
            });
            let title = file
                .and_then(|f| f.title.clone())
                .or_else(|| entry.name.clone())
                .unwrap_or_else(|| entry.file.clone());
            let version = file
                .and_then(|f| f.version.clone())
                .or_else(|| entry.version.clone());
            match version {
                Some(v) => format!("{title} {v} ({})", entry.file),
                None => format!("{title} ({})", entry.file),
            }
        })
        .collect();
    if let Some(utc) = &pack.built_utc {
        parts.push(format!("built {utc}"));
    }
    if let Some(path) = &pack.path {
        parts.push(path.clone());
    }
    (message, parts.join(" · "))
}

/// The log line for a game started with the pack `name` in `game`'s
/// ModData, read as the Mods section reads it.
pub fn play_log_for(game: &Path, sources: &Sources, name: &str) -> (String, String) {
    let report = report(game, sources);
    match report.packs.iter().find(|p| p.name == name) {
        Some(pack) => play_log(pack, report.library.as_ref()),
        None => (
            format!("Mods: the game starts with the {name} pack"),
            "The pack could not be read from the game's ModData folder.".into(),
        ),
    }
}

#[tauri::command]
pub async fn game_mods(state: tauri::State<'_, super::AppState>) -> Result<ModsReport, String> {
    let settings = state.settings();
    let game = settings
        .game_dir
        .ok_or_else(|| "No game folder yet".to_string())?;
    let sources = Sources::this_pc(settings.frosty_dir);
    tauri::async_runtime::spawn_blocking(move || report(&game, &sources))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn mod_screenshots(
    state: tauri::State<'_, super::AppState>,
    file: String,
) -> Result<Vec<String>, String> {
    let settings = state.settings();
    let game = settings
        .game_dir
        .ok_or_else(|| "No game folder yet".to_string())?;
    let sources = Sources::this_pc(settings.frosty_dir);
    tauri::async_runtime::spawn_blocking(move || screenshots(&game, &sources, &file))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests;
