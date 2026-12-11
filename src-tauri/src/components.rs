// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! Updates of a game's component (its server) on their own, between
//! launcher releases (docs/GAME-MODULES.md).
//!
//! A component is published as releases at the address `games/games.json`
//! gives for it: one that describes its latest release as GitHub's
//! `releases/latest` does, with its tag, notes, page and files. Everything
//! else is found from there. A release is taken only when all of this holds, and
//! anything else is an error that changes nothing:
//!
//! - the component has a public key in the list; without one it only ever
//!   arrives with the launcher;
//! - the release's `SHA256SUMS.txt` carries a minisign signature
//!   (`SHA256SUMS.txt.minisig`) made with that key;
//! - the release's archive has the SHA-256 those sums list;
//! - the program inside has the SHA-256 the archive's own `build-info.json`
//!   records, which also names this release and a clean source tree;
//! - the release is newer than the version in use. Nothing here ever goes
//!   back to an older one.
//!
//! A release that passed is unpacked beside the others in the component's
//! store (`<local data>/games/<game>/<component>/<tag>/`) and used once it
//! is made the active one. The copy the launcher was built with stays where
//! it is and is used again whenever no newer, intact download is active.
//!
//! This is the mechanism; a game's backend says what its component is
//! ([`Component`]) and offers the commands the window calls.

use crate::pin;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

/// A component of a game, as its backend describes it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Component {
    pub game: &'static str,
    pub id: &'static str,
    /// The address that describes its latest release (`games/games.json`).
    pub releases: &'static str,
    /// The minisign public key its releases are signed with; without one
    /// the component has no updates of its own.
    pub public_key: Option<&'static str>,
    /// The release asset holding the program: a ZIP.
    pub asset: &'static str,
    /// The program inside the ZIP, at its root.
    pub executable: &'static str,
    /// The program's file name once unpacked.
    pub file: &'static str,
    /// Other files at the ZIP's root that are kept beside the program.
    pub notices: Vec<&'static str>,
    /// The version the launcher was built with.
    pub bundled_tag: &'static str,
}

/// A published release of a component.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Release {
    pub tag: String,
    pub title: String,
    /// The release's own notes, as its publisher wrote them (Markdown).
    pub notes: String,
    /// Its page, for the details, when the release names one.
    pub url: Option<String>,
    pub published_utc: Option<String>,
}

/// What a check found.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Check {
    /// The version in use: the active download, else the bundled one.
    pub in_use: String,
    pub bundled: String,
    /// The component has a key, so it can update on its own.
    pub updatable: bool,
    /// The latest release, when it is newer than the one in use.
    pub latest: Option<Release>,
}

const USER_AGENT: &str = "Afterhours-Launcher";
const CHECK_TIMEOUT: Duration = Duration::from_secs(15);
/// No single read of a download may stall longer than this.
const READ_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_RELEASE_JSON: u64 = 1024 * 1024;
const MAX_SUMS: u64 = 256 * 1024;
const MAX_SIGNATURE: u64 = 8 * 1024;
/// Larger than any server archive by an order of magnitude.
const MAX_ASSET: u64 = 512 * 1024 * 1024;
const MAX_NOTES: usize = 16 * 1024;
const SUMS: &str = "SHA256SUMS.txt";
const SUMS_SIGNATURE: &str = "SHA256SUMS.txt.minisig";
const BUILD_INFO: &str = "build-info.json";
const ACTIVE: &str = "active.json";
const INSTALLED: &str = "installed.json";

fn version(tag: &str) -> Option<semver::Version> {
    if !pin::is_release_tag(tag) {
        return None;
    }
    semver::Version::parse(tag.strip_prefix('v')?).ok()
}

/// Whether `tag` is a release newer than `than`.
pub fn is_newer(tag: &str, than: &str) -> bool {
    match (version(tag), version(than)) {
        (Some(a), Some(b)) => a > b,
        _ => false,
    }
}

/// The component's store: `<local data>/games/<game>/<component>`.
pub fn store_dir(local_data: &Path, component: &Component) -> PathBuf {
    local_data
        .join("games")
        .join(component.game)
        .join(component.id)
}

fn tag_dir(store: &Path, tag: &str) -> PathBuf {
    store.join(tag)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Installed {
    tag: String,
    executable_sha256: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct ActiveTag {
    tag: String,
}

/// A downloaded release in use.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Active {
    pub tag: String,
    /// The program.
    pub path: PathBuf,
}

/// Files already hashed in this run, by path, size and modification time:
/// the active program is asked for on every command the game runs.
type Hashed = HashMap<(PathBuf, u64, std::time::SystemTime), String>;
static HASHED: Mutex<Option<Hashed>> = Mutex::new(None);

fn file_sha256(path: &Path) -> Option<String> {
    let meta = std::fs::metadata(path).ok()?;
    let key = (path.to_path_buf(), meta.len(), meta.modified().ok()?);
    if let Ok(guard) = HASHED.lock()
        && let Some(known) = guard.as_ref().and_then(|map| map.get(&key))
    {
        return Some(known.clone());
    }
    let hash = pin::sha256_file(path).ok()?;
    if let Ok(mut guard) = HASHED.lock() {
        guard
            .get_or_insert_with(HashMap::new)
            .insert(key, hash.clone());
    }
    Some(hash)
}

/// The downloaded release in use, if one is active, intact and newer than
/// the bundled copy. A launcher update that brings a newer copy than the
/// active download therefore wins by itself.
pub fn active(component: &Component, store: &Path) -> Option<Active> {
    let chosen: ActiveTag =
        serde_json::from_slice(&std::fs::read(store.join(ACTIVE)).ok()?).ok()?;
    if !is_newer(&chosen.tag, component.bundled_tag) {
        return None;
    }
    let dir = tag_dir(store, &chosen.tag);
    let installed: Installed =
        serde_json::from_slice(&std::fs::read(dir.join(INSTALLED)).ok()?).ok()?;
    let path = dir.join(component.file);
    if installed.tag != chosen.tag || file_sha256(&path)? != installed.executable_sha256 {
        return None;
    }
    Some(Active {
        tag: chosen.tag,
        path,
    })
}

/// The version in use: the active download's, else the bundled one.
pub fn in_use(component: &Component, store: &Path) -> String {
    active(component, store).map_or_else(|| component.bundled_tag.to_owned(), |a| a.tag)
}

fn client(timeout: Option<Duration>) -> Result<reqwest::Client, String> {
    // As the updater plugin does: reqwest is built without a TLS provider of
    // its own.
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let mut builder = reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .connect_timeout(CHECK_TIMEOUT)
        .read_timeout(READ_TIMEOUT);
    if let Some(timeout) = timeout {
        builder = builder.timeout(timeout);
    }
    builder
        .build()
        .map_err(|e| format!("No download client: {e}"))
}

/// The body of `url`, refused past `limit` bytes.
async fn fetch(client: &reqwest::Client, url: &str, limit: u64) -> Result<Vec<u8>, String> {
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("{url} could not be reached: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("{url} answered {}.", response.status()));
    }
    let mut body = Vec::new();
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("{url} stopped answering: {e}"))?;
        if body.len() as u64 + chunk.len() as u64 > limit {
            return Err(format!("{url} is larger than {limit} bytes."));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
}

#[derive(Deserialize)]
struct GithubRelease {
    tag_name: String,
    #[serde(default)]
    assets: Vec<Asset>,
    name: Option<String>,
    body: Option<String>,
    html_url: Option<String>,
    published_at: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
}

/// Look for a release newer than the one in use. A component without a key
/// is not looked up at all.
pub async fn check(component: &Component, store: &Path) -> Result<Check, String> {
    let in_use = in_use(component, store);
    let mut found = Check {
        in_use: in_use.clone(),
        bundled: component.bundled_tag.to_owned(),
        updatable: component.public_key.is_some(),
        latest: None,
    };
    if !found.updatable {
        return Ok(found);
    }
    let release = latest(&client(Some(CHECK_TIMEOUT))?, component).await?;
    if release.draft || release.prerelease || !is_newer(&release.tag_name, &in_use) {
        return Ok(found);
    }
    let page = release.html_url.filter(|url| pin::is_web_url(url));
    if let (Some(page), Ok(mut pages)) = (&page, PAGES.lock()) {
        pages.insert(page.clone());
    }
    found.latest = Some(Release {
        title: release
            .name
            .filter(|name| !name.trim().is_empty())
            .unwrap_or_else(|| release.tag_name.clone()),
        notes: release
            .body
            .unwrap_or_default()
            .chars()
            .take(MAX_NOTES)
            .collect(),
        url: page,
        published_utc: release.published_at,
        tag: release.tag_name,
    });
    Ok(found)
}

/// What the component's releases address says of its latest release.
async fn latest(client: &reqwest::Client, component: &Component) -> Result<GithubRelease, String> {
    if !pin::is_web_url(component.releases) {
        return Err(format!(
            "{} is not an address the launcher uses.",
            component.releases
        ));
    }
    let body = fetch(client, component.releases, MAX_RELEASE_JSON).await?;
    serde_json::from_slice(&body)
        .map_err(|e| format!("{} did not describe a release: {e}", component.releases))
}

/// The release pages checks have found. Only these are opened
/// ([`open_release_page`]), so the window opens no address it was not given
/// by a release.
static PAGES: Mutex<std::collections::BTreeSet<String>> =
    Mutex::new(std::collections::BTreeSet::new());

/// Open a release's page in the browser, when a check found it.
#[tauri::command]
pub fn open_release_page(app: tauri::AppHandle, url: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    if !PAGES.lock().is_ok_and(|pages| pages.contains(&url)) {
        return Err("That page is not one a release named.".into());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

/// The key as the list gives it: the base64 line of a minisign public key,
/// or (as Tauri's updater takes one) the base64 of the whole key file.
fn public_key(text: &str) -> Result<minisign_verify::PublicKey, String> {
    if let Ok(key) = minisign_verify::PublicKey::from_base64(text.trim()) {
        return Ok(key);
    }
    let file = decode_base64(text.trim()).and_then(|bytes| String::from_utf8(bytes).ok());
    file.and_then(|file| minisign_verify::PublicKey::decode(&file).ok())
        .ok_or_else(|| "The component's public key is not a minisign key.".to_owned())
}

fn decode_base64(text: &str) -> Option<Vec<u8>> {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = Vec::with_capacity(text.len() / 4 * 3);
    let (mut bits, mut count) = (0u32, 0u8);
    for byte in text.bytes().filter(|b| *b != b'=') {
        let value = TABLE.iter().position(|c| *c == byte)? as u32;
        bits = (bits << 6) | value;
        count += 6;
        if count >= 8 {
            count -= 8;
            out.push((bits >> count) as u8);
            bits &= (1 << count) - 1;
        }
    }
    Some(out)
}

/// Whether `signature` (a `.minisig` file's text) is `key`'s over `bytes`.
pub fn verify_signature(key: &str, bytes: &[u8], signature: &str) -> Result<(), String> {
    let key = public_key(key)?;
    let signature = minisign_verify::Signature::decode(signature)
        .map_err(|e| format!("The release's signature cannot be read: {e}"))?;
    key.verify(bytes, &signature, true)
        .map_err(|e| format!("The release is not signed with this component's key: {e}"))
}

/// The SHA-256 `SHA256SUMS.txt` lists for `name` (`<hash>  <name>` or
/// `<hash> *<name>` lines).
fn listed_sum(sums: &str, name: &str) -> Option<String> {
    sums.lines().find_map(|line| {
        let (hash, file) = line.trim().split_once(' ')?;
        let file = file.trim_start_matches([' ', '*']);
        (file == name && pin::is_sha256_hex(&hash.to_ascii_lowercase()))
            .then(|| hash.to_ascii_lowercase())
    })
}

fn u16_at(bytes: &[u8], at: usize) -> Option<usize> {
    Some(u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?) as usize)
}

fn u32_at(bytes: &[u8], at: usize) -> Option<usize> {
    Some(u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?) as usize)
}

/// The files named `wanted` at the root of a ZIP, unpacked. Stored and
/// deflated entries only; no ZIP64, no encryption: a release archive is
/// small and plain, and anything else is refused.
pub fn unzip(zip: &[u8], wanted: &[&str], limit: u64) -> Result<HashMap<String, Vec<u8>>, String> {
    let bad = || "The release's archive is not a plain ZIP.".to_owned();
    // The end record is the last 22 bytes, before an optional comment.
    let end = (0..=zip.len().saturating_sub(22))
        .rev()
        .take(66_000)
        .find(|at| zip.get(*at..*at + 4) == Some(&[0x50, 0x4b, 0x05, 0x06][..]))
        .ok_or_else(bad)?;
    let entries = u16_at(zip, end + 10).ok_or_else(bad)?;
    let mut at = u32_at(zip, end + 16).ok_or_else(bad)?;
    let mut out = HashMap::new();
    for _ in 0..entries {
        if zip.get(at..at + 4) != Some(&[0x50, 0x4b, 0x01, 0x02][..]) {
            return Err(bad());
        }
        let flags = u16_at(zip, at + 8).ok_or_else(bad)?;
        let method = u16_at(zip, at + 10).ok_or_else(bad)?;
        let crc = u32_at(zip, at + 16).ok_or_else(bad)? as u32;
        let packed = u32_at(zip, at + 20).ok_or_else(bad)?;
        let size = u32_at(zip, at + 24).ok_or_else(bad)?;
        let name_len = u16_at(zip, at + 28).ok_or_else(bad)?;
        let extra_len = u16_at(zip, at + 30).ok_or_else(bad)?;
        let comment_len = u16_at(zip, at + 32).ok_or_else(bad)?;
        let local = u32_at(zip, at + 42).ok_or_else(bad)?;
        let name = std::str::from_utf8(zip.get(at + 46..at + 46 + name_len).ok_or_else(bad)?)
            .map_err(|_| bad())?;
        if wanted.contains(&name) {
            if flags & 1 != 0 || packed == u32::MAX as usize || size == u32::MAX as usize {
                return Err(bad());
            }
            if size as u64 > limit {
                return Err(format!("{name} in the release's archive is too large."));
            }
            if zip.get(local..local + 4) != Some(&[0x50, 0x4b, 0x03, 0x04][..]) {
                return Err(bad());
            }
            let start = local
                + 30
                + u16_at(zip, local + 26).ok_or_else(bad)?
                + u16_at(zip, local + 28).ok_or_else(bad)?;
            let data = zip.get(start..start + packed).ok_or_else(bad)?;
            let bytes = match method {
                0 => data.to_vec(),
                8 => {
                    let mut unpacked = Vec::with_capacity(size);
                    flate2::read::DeflateDecoder::new(data)
                        .take(size as u64 + 1)
                        .read_to_end(&mut unpacked)
                        .map_err(|_| bad())?;
                    unpacked
                }
                _ => return Err(bad()),
            };
            let mut check = flate2::Crc::new();
            check.update(&bytes);
            if bytes.len() != size || check.sum() != crc {
                return Err(format!("{name} in the release's archive is damaged."));
            }
            out.insert(name.to_owned(), bytes);
        }
        at += 46 + name_len + extra_len + comment_len;
    }
    for name in wanted {
        if !out.contains_key(*name) {
            return Err(format!("The release's archive has no {name} at its root."));
        }
    }
    Ok(out)
}

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// What the archive's `build-info.json` must say of the program beside it.
fn check_build_info(info: &[u8], tag: &str, executable_sha256: &str) -> Result<(), String> {
    let info: serde_json::Value =
        serde_json::from_slice(info.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(info))
            .map_err(|e| format!("{BUILD_INFO} in the release's archive cannot be read: {e}"))?;
    if info["executable_sha256"].as_str() != Some(executable_sha256) {
        return Err(format!(
            "{BUILD_INFO} does not record the program that came with it."
        ));
    }
    if info["release"].as_str() != Some(tag) {
        return Err(format!("{BUILD_INFO} is not for {tag}."));
    }
    if info["dirty_source"].as_bool() == Some(true) {
        return Err(format!("{BUILD_INFO} reports a dirty source tree."));
    }
    Ok(())
}

fn write_atomically(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let partial = path.with_extension("partial");
    std::fs::write(&partial, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&partial, path).map_err(|e| e.to_string())
}

/// Download release `tag`, check every byte of it as the module says, and
/// unpack it in the store. It is not used until [`activate`]. `progress`
/// hears the archive's bytes so far and its size when the host says it.
pub async fn download(
    component: &Component,
    tag: &str,
    store: &Path,
    progress: impl Fn(u64, Option<u64>),
) -> Result<(), String> {
    let key = component
        .public_key
        .ok_or("This component has no key, so it updates only with the launcher.")?;
    if !is_newer(tag, &in_use(component, store)) {
        return Err(format!("{tag} is not newer than the version in use."));
    }
    let client = client(None)?;
    // The files of the latest release, which has to be this one still.
    let release = latest(&client, component).await?;
    if release.tag_name != tag || release.draft || release.prerelease {
        return Err(format!("{tag} is no longer the latest release."));
    }
    let file = |name: &str| {
        release
            .assets
            .iter()
            .find(|asset| asset.name == name)
            .map(|asset| asset.browser_download_url.clone())
            .filter(|url| pin::is_web_url(url))
            .ok_or_else(|| format!("{tag} has no {name}."))
    };
    let (sums_url, signature_url, asset_url) =
        (file(SUMS)?, file(SUMS_SIGNATURE)?, file(component.asset)?);
    let sums = fetch(&client, &sums_url, MAX_SUMS).await?;
    let signature = fetch(&client, &signature_url, MAX_SIGNATURE).await?;
    verify_signature(key, &sums, &String::from_utf8_lossy(&signature))?;
    let expected = listed_sum(&String::from_utf8_lossy(&sums), component.asset)
        .ok_or_else(|| format!("{tag}'s {SUMS} does not list {}.", component.asset))?;

    std::fs::create_dir_all(store).map_err(|e| e.to_string())?;
    let archive = store.join(format!("{tag}.zip.partial"));
    let fetched = fetch_file(&client, &asset_url, &archive, &progress).await;
    let unpacked = match fetched {
        Ok(actual) if actual == expected => std::fs::read(&archive)
            .map_err(|e| e.to_string())
            .and_then(|zip| unpack(component, tag, store, &zip)),
        Ok(_) => Err(format!(
            "{} does not match {tag}'s signed {SUMS}.",
            component.asset
        )),
        Err(e) => Err(e),
    };
    let _ = std::fs::remove_file(&archive);
    unpacked
}

/// Stream `url` into `path`; its SHA-256.
async fn fetch_file(
    client: &reqwest::Client,
    url: &str,
    path: &Path,
    progress: &impl Fn(u64, Option<u64>),
) -> Result<String, String> {
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("{url} could not be reached: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("{url} answered {}.", response.status()));
    }
    let total = response.content_length();
    if total.is_some_and(|total| total > MAX_ASSET) {
        return Err(format!("{url} is larger than {MAX_ASSET} bytes."));
    }
    let mut file = std::fs::File::create(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut done = 0u64;
    progress(0, total);
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| format!("The download stopped: {e}"))?;
        done += chunk.len() as u64;
        if done > MAX_ASSET {
            return Err(format!("{url} is larger than {MAX_ASSET} bytes."));
        }
        hasher.update(&chunk);
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        progress(done, total);
    }
    file.flush().map_err(|e| e.to_string())?;
    Ok(hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

/// Unpack a verified archive as release `tag` in the store.
fn unpack(component: &Component, tag: &str, store: &Path, zip: &[u8]) -> Result<(), String> {
    let mut wanted = vec![component.executable];
    wanted.extend(component.notices.iter().copied());
    let files = unzip(zip, &wanted, MAX_ASSET)?;
    let program = &files[component.executable];
    let executable_sha256 = sha256(program);
    if let Some(info) = files.get(BUILD_INFO) {
        check_build_info(info, tag, &executable_sha256)?;
    }
    let staging = store.join(format!("{tag}.partial"));
    let _ = std::fs::remove_dir_all(&staging);
    std::fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
    std::fs::write(staging.join(component.file), program).map_err(|e| e.to_string())?;
    for name in &component.notices {
        std::fs::write(staging.join(name), &files[*name]).map_err(|e| e.to_string())?;
    }
    let installed = Installed {
        tag: tag.to_owned(),
        executable_sha256,
    };
    std::fs::write(
        staging.join(INSTALLED),
        serde_json::to_vec_pretty(&installed).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    let dir = tag_dir(store, tag);
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::rename(&staging, &dir).map_err(|e| e.to_string())
}

/// Use the downloaded release `tag` from now on. Refused unless it is
/// unpacked, intact and newer than the bundled copy.
pub fn activate(component: &Component, store: &Path, tag: &str) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(&ActiveTag {
        tag: tag.to_owned(),
    })
    .map_err(|e| e.to_string())?;
    let previous = std::fs::read(store.join(ACTIVE)).ok();
    write_atomically(&store.join(ACTIVE), &bytes)?;
    if active(component, store).is_none_or(|now| now.tag != tag) {
        // Not usable after all: leave things as they were.
        match previous {
            Some(previous) => write_atomically(&store.join(ACTIVE), &previous)?,
            None => std::fs::remove_file(store.join(ACTIVE)).map_err(|e| e.to_string())?,
        }
        return Err(format!("{tag} is not downloaded, or is damaged."));
    }
    // Earlier downloads are not needed any more.
    if let Ok(entries) = std::fs::read_dir(store) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            if entry.path().is_dir() && name.to_string_lossy() != tag {
                let _ = std::fs::remove_dir_all(entry.path());
            }
        }
    }
    Ok(())
}

/// Go back to the bundled copy: no download is active any more.
pub fn revert(store: &Path) -> Result<(), String> {
    match std::fs::remove_file(store.join(ACTIVE)) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests;
