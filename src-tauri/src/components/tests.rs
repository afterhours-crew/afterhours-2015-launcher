// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! A made-up component, released on a stand-in for GitHub that runs on this
//! PC for the length of a test, and signed with a key made for that test run
//! and never kept. No real server, repository or key is involved.

use super::*;
use ring::signature::{Ed25519KeyPair, KeyPair};
use std::{
    io::{BufRead, BufReader},
    net::TcpListener,
    sync::{Arc, Mutex as StdMutex},
};

const REPOSITORY: &str = "someone/racer-server";
const LATEST: &str = "/someone/racer-server/releases/latest";
const ASSET: &str = "Racer-windows-x64.zip";

fn b64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let n = chunk.iter().fold(0u32, |n, b| (n << 8) | *b as u32) << (8 * (3 - chunk.len()));
        for i in 0..4 {
            if i <= chunk.len() {
                out.push(TABLE[((n >> (18 - 6 * i)) & 63) as usize] as char);
            } else {
                out.push('=');
            }
        }
    }
    out
}

/// A signing key for one test, and its public key as the games list takes it.
struct Signer {
    pair: Ed25519KeyPair,
    id: [u8; 8],
}

impl Signer {
    fn new(id: u8) -> Signer {
        let document = Ed25519KeyPair::generate_pkcs8(&ring::rand::SystemRandom::new()).unwrap();
        Signer {
            pair: Ed25519KeyPair::from_pkcs8(document.as_ref()).unwrap(),
            id: [id; 8],
        }
    }

    fn public_key(&self) -> &'static str {
        let mut bytes = b"Ed".to_vec();
        bytes.extend(self.id);
        bytes.extend(self.pair.public_key().as_ref());
        Box::leak(b64(&bytes).into_boxed_str())
    }

    /// A `.minisig` file for `bytes`.
    fn sign(&self, bytes: &[u8]) -> String {
        let signature = self.pair.sign(bytes);
        let mut first = b"Ed".to_vec();
        first.extend(self.id);
        first.extend(signature.as_ref());
        let comment = "made for a test";
        let mut global = signature.as_ref().to_vec();
        global.extend(comment.as_bytes());
        format!(
            "untrusted comment: a test's signature\n{}\ntrusted comment: {comment}\n{}\n",
            b64(&first),
            b64(self.pair.sign(&global).as_ref())
        )
    }
}

/// A ZIP of `files`, stored or deflated.
fn zip(files: &[(&str, &[u8])], deflate: bool) -> Vec<u8> {
    let mut out = Vec::new();
    let mut directory = Vec::new();
    for (name, bytes) in files {
        let mut crc = flate2::Crc::new();
        crc.update(bytes);
        let data = if deflate {
            let mut encoder =
                flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::default());
            encoder.write_all(bytes).unwrap();
            encoder.finish().unwrap()
        } else {
            bytes.to_vec()
        };
        let method: u16 = if deflate { 8 } else { 0 };
        let offset = out.len() as u32;
        let mut fields = Vec::new();
        fields.extend(method.to_le_bytes());
        fields.extend([0u8; 4]); // time and date
        fields.extend(crc.sum().to_le_bytes());
        fields.extend((data.len() as u32).to_le_bytes());
        fields.extend((bytes.len() as u32).to_le_bytes());
        fields.extend((name.len() as u16).to_le_bytes());
        fields.extend(0u16.to_le_bytes()); // extra
        out.extend([0x50, 0x4b, 0x03, 0x04, 20, 0, 0, 0]);
        out.extend(&fields);
        out.extend(name.as_bytes());
        out.extend(&data);
        directory.extend([0x50, 0x4b, 0x01, 0x02, 20, 0, 20, 0, 0, 0]);
        directory.extend(&fields);
        directory.extend([0u8; 2]); // comment
        directory.extend([0u8; 8]); // disk, attributes
        directory.extend(offset.to_le_bytes());
        directory.extend(name.as_bytes());
    }
    let at = out.len() as u32;
    out.extend(&directory);
    out.extend([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0]);
    out.extend((files.len() as u16).to_le_bytes());
    out.extend((files.len() as u16).to_le_bytes());
    out.extend((directory.len() as u32).to_le_bytes());
    out.extend(at.to_le_bytes());
    out.extend(0u16.to_le_bytes());
    out
}

/// A stand-in for a component's releases host on this PC: answers
/// `GET <path>` with the bytes set for it, anything else with 404, and counts
/// the requests. Its releases address is `<base>/releases/latest`.
struct Host {
    files: Arc<StdMutex<HashMap<String, Vec<u8>>>>,
    hits: Arc<StdMutex<Vec<String>>>,
    base: String,
}

impl Host {
    fn start() -> Host {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let files: Arc<StdMutex<HashMap<String, Vec<u8>>>> = Arc::default();
        let hits: Arc<StdMutex<Vec<String>>> = Arc::default();
        let (served, seen) = (files.clone(), hits.clone());
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { continue };
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut line = String::new();
                if reader.read_line(&mut line).is_err() {
                    continue;
                }
                let path = line.split(' ').nth(1).unwrap_or("").to_owned();
                // The rest of the request's head.
                let mut header = String::new();
                while reader.read_line(&mut header).is_ok_and(|n| n > 2) {
                    header.clear();
                }
                seen.lock().unwrap().push(path.clone());
                let body = served.lock().unwrap().get(&path).cloned();
                let (status, body) = match body {
                    Some(body) => ("200 OK", body),
                    None => ("404 Not Found", b"nothing here".to_vec()),
                };
                let _ = write!(
                    stream,
                    "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                let _ = stream.write_all(&body);
            }
        });
        Host { files, hits, base }
    }

    fn put(&self, path: &str, bytes: impl Into<Vec<u8>>) {
        self.files
            .lock()
            .unwrap()
            .insert(path.to_owned(), bytes.into());
    }

    /// This host's releases address, for a component's `releases`.
    fn releases(&self) -> &'static str {
        Box::leak(format!("{}{LATEST}", self.base).into_boxed_str())
    }

    /// The files of release `tag` as its description lists them.
    fn assets(&self, tag: &str) -> serde_json::Value {
        let base = format!("{}/{REPOSITORY}/releases/download/{tag}", self.base);
        serde_json::json!([SUMS, SUMS_SIGNATURE, ASSET]
            .iter()
            .map(|name| serde_json::json!({"name": name, "browser_download_url": format!("{base}/{name}")}))
            .collect::<Vec<_>>())
    }

    /// Publish `tag` as the latest release, with its archive and signed sums.
    fn publish(&self, signer: &Signer, tag: &str, archive: &[u8]) {
        let latest = serde_json::json!({
            "tag_name": tag,
            "name": format!("Racer server {tag}"),
            "body": "## Fixed\n\n- Rivals stay on the road.",
            "html_url": format!("{}/{REPOSITORY}/releases/tag/{tag}", self.base),
            "published_at": "2026-12-10T12:00:00Z",
            "draft": false,
            "prerelease": false,
            "assets": self.assets(tag),
        });
        self.put(LATEST, serde_json::to_vec(&latest).unwrap());
        let sums = format!(
            "{}  {ASSET}\n{}  other.txt\n",
            sha256(archive),
            "0".repeat(64)
        );
        let base = format!("/{REPOSITORY}/releases/download/{tag}");
        self.put(
            &format!("{base}/{SUMS_SIGNATURE}"),
            signer.sign(sums.as_bytes()),
        );
        self.put(&format!("{base}/{SUMS}"), sums);
        self.put(&format!("{base}/{ASSET}"), archive);
    }
}

/// The archive of release `tag`: the program, a notice and what the build said.
fn archive(tag: &str, program: &[u8]) -> Vec<u8> {
    let info = serde_json::json!({
        "release": tag,
        "executable_sha256": sha256(program),
        "dirty_source": false,
    });
    zip(
        &[
            ("Racer.exe", program),
            ("LICENSE", b"MIT"),
            (BUILD_INFO, serde_json::to_vec(&info).unwrap().as_slice()),
            ("README.txt", b"not kept"),
        ],
        true,
    )
}

fn component(host: &Host, public_key: Option<&'static str>) -> Component {
    Component {
        game: "racer",
        id: "server",
        releases: host.releases(),
        public_key,
        asset: ASSET,
        executable: "Racer.exe",
        file: "RacerServer.exe",
        notices: vec!["LICENSE", BUILD_INFO],
    }
}

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "afterhours-components-{name}-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&dir);
    dir
}

#[test]
fn versions_are_ordered_as_releases_and_nothing_else_is_newer() {
    assert!(is_newer("v0.5.1", "v0.5.0"));
    assert!(is_newer("v0.10.0", "v0.9.9"));
    assert!(is_newer("v1.0.0", "v1.0.0-rc.1"));
    assert!(!is_newer("v0.5.0", "v0.5.0"));
    assert!(!is_newer("v0.4.9", "v0.5.0"));
    for bad in ["0.5.1", "v0.5", "latest", "v0.5.1/../x", ""] {
        assert!(!is_newer(bad, "v0.5.0"), "{bad}");
        assert!(!is_newer("v0.5.1", bad), "{bad}");
    }
}

#[test]
fn a_signature_counts_only_from_the_components_key_over_these_bytes() {
    let signer = Signer::new(1);
    let other = Signer::new(2);
    let sums = b"abc  file.zip\n";
    let signature = signer.sign(sums);
    assert_eq!(
        verify_signature(signer.public_key(), sums, &signature),
        Ok(())
    );
    // Tauri's form of a public key: the base64 of the whole key file.
    let file = format!(
        "untrusted comment: minisign public key\n{}\n",
        signer.public_key()
    );
    assert_eq!(
        verify_signature(&b64(file.as_bytes()), sums, &signature),
        Ok(())
    );

    assert!(verify_signature(other.public_key(), sums, &signature).is_err());
    assert!(verify_signature(signer.public_key(), b"abd  file.zip\n", &signature).is_err());
    assert!(verify_signature(signer.public_key(), sums, &other.sign(sums)).is_err());
    // Another key that claims this key's id is still another key.
    let forger = Signer {
        pair: other.pair,
        id: signer.id,
    };
    assert!(verify_signature(signer.public_key(), sums, &forger.sign(sums)).is_err());
    assert!(verify_signature(signer.public_key(), sums, "not a signature").is_err());
    assert!(verify_signature("not a key", sums, &signature).is_err());
}

/// What a component's release publishes, made by the tool its release job
/// signs with (`tauri signer sign`, whose `.sig` is the base64 of the
/// `.minisig` file), with a key made for this fixture alone.
#[test]
fn a_signature_from_the_release_signer_is_accepted() {
    let key = include_str!("fixtures/tauri-signer/key.pub");
    let sums = include_bytes!("fixtures/tauri-signer/SHA256SUMS.txt");
    let signature = include_str!("fixtures/tauri-signer/SHA256SUMS.txt.minisig");
    assert_eq!(verify_signature(key, sums, signature), Ok(()));
    let mut changed = sums.to_vec();
    changed[0] ^= 1;
    assert!(verify_signature(key, &changed, signature).is_err());
}

/// Every key the game list gives is one the updater can read.
#[test]
fn every_listed_key_is_a_minisign_key() {
    let games = crate::pin::Games::parse(include_str!("../../../games/games.json")).unwrap();
    for component in games.games.iter().flat_map(|game| &game.components) {
        if let Some(key) = &component.public_key {
            assert!(public_key(key).is_ok(), "{}", component.id);
        }
    }
}

#[test]
fn an_archive_gives_exactly_the_named_files_or_an_error() {
    let files: [(&str, &[u8]); 3] = [
        ("Racer.exe", &[7u8; 5000]),
        ("LICENSE", b"MIT"),
        ("docs/readme.txt", b"deeper"),
    ];
    for deflate in [false, true] {
        let bytes = zip(&files, deflate);
        let out = unzip(&bytes, &["Racer.exe", "LICENSE"], 1 << 20).unwrap();
        assert_eq!(out.len(), 2);
        assert_eq!(out["Racer.exe"], vec![7u8; 5000]);
        assert_eq!(out["LICENSE"], b"MIT");
        assert!(
            unzip(&bytes, &["Missing.exe"], 1 << 20)
                .unwrap_err()
                .contains("no Missing.exe")
        );
        assert!(
            unzip(&bytes, &["Racer.exe"], 4999)
                .unwrap_err()
                .contains("too large")
        );
    }
    // A changed byte of a stored file no longer matches its checksum.
    let mut damaged = zip(&files, false);
    let at = damaged.windows(4).position(|w| w == [7, 7, 7, 7]).unwrap();
    damaged[at] = 8;
    assert!(
        unzip(&damaged, &["Racer.exe"], 1 << 20)
            .unwrap_err()
            .contains("damaged")
    );
    for junk in [&b""[..], b"PK", b"not a zip at all, only some text"] {
        assert!(unzip(junk, &["Racer.exe"], 1 << 20).is_err());
    }
}

#[test]
fn the_sums_file_is_read_in_both_of_its_usual_forms() {
    let (a, b) = ("a".repeat(64), "B".repeat(64));
    let sums = format!(
        "{a}  one.zip\n{b} *two.zip\nnot a line\n{}  short.zip\n",
        "c".repeat(10)
    );
    assert_eq!(listed_sum(&sums, "one.zip"), Some(a));
    assert_eq!(listed_sum(&sums, "two.zip"), Some("b".repeat(64)));
    assert_eq!(listed_sum(&sums, "three.zip"), None);
    assert_eq!(listed_sum(&sums, "short.zip"), None);
}

// Spec: GUI-CMP-006
#[tokio::test]
async fn a_signed_newer_release_is_found_downloaded_and_used_and_can_be_left_again() {
    let signer = Signer::new(3);
    let host = Host::start();
    let component = component(&host, Some(signer.public_key()));
    let store = scratch("flow");
    let program = b"the v0.5.1 program".repeat(900);
    host.publish(&signer, "v0.5.1", &archive("v0.5.1", &program));

    // Before anything: nothing is installed, and any release is offered.
    assert_eq!(in_use(&component, &store), None);
    assert_eq!(active(&component, &store), None);

    let found = check(&component, &store).await.unwrap();
    assert_eq!(found.in_use, None);
    assert!(found.updatable);
    let latest = found.latest.unwrap();
    assert_eq!(latest.tag, "v0.5.1");
    assert_eq!(latest.title, "Racer server v0.5.1");
    assert!(latest.notes.contains("Rivals stay on the road"));
    let page = latest.url.unwrap();
    assert!(page.ends_with("/someone/racer-server/releases/tag/v0.5.1"));
    assert!(
        PAGES.lock().unwrap().contains(&page),
        "the page can be opened"
    );

    let seen: StdMutex<Vec<(u64, Option<u64>)>> = StdMutex::default();
    download(&component, "v0.5.1", &store, |done, total| {
        seen.lock().unwrap().push((done, total));
    })
    .await
    .unwrap();
    let seen = seen.into_inner().unwrap();
    let size = host.files.lock().unwrap()
        [&format!("/{REPOSITORY}/releases/download/v0.5.1/{ASSET}")]
        .len() as u64;
    assert_eq!(seen.first(), Some(&(0, Some(size))));
    assert_eq!(seen.last(), Some(&(size, Some(size))));
    assert!(seen.windows(2).all(|pair| pair[0].0 <= pair[1].0));

    // Downloaded is not yet used.
    assert_eq!(in_use(&component, &store), None);
    let dir = store.join("v0.5.1");
    assert_eq!(std::fs::read(dir.join("RacerServer.exe")).unwrap(), program);
    assert_eq!(std::fs::read(dir.join("LICENSE")).unwrap(), b"MIT");
    assert!(dir.join(BUILD_INFO).is_file());
    assert!(
        !dir.join("README.txt").exists(),
        "only the named files are kept"
    );
    assert!(!store.join("v0.5.1.zip.partial").exists());

    activate(&component, &store, "v0.5.1").unwrap();
    let now = active(&component, &store).unwrap();
    assert_eq!(now.tag, "v0.5.1");
    assert_eq!(now.path, dir.join("RacerServer.exe"));
    assert_eq!(in_use(&component, &store).as_deref(), Some("v0.5.1"));
    // Nothing newer than what is in use now.
    assert_eq!(check(&component, &store).await.unwrap().latest, None);

    // A program changed on disk is not used.
    std::fs::write(dir.join("RacerServer.exe"), b"something else").unwrap();
    assert_eq!(active(&component, &store), None);
    assert_eq!(in_use(&component, &store), None);
    std::fs::write(dir.join("RacerServer.exe"), &program).unwrap();
    assert!(active(&component, &store).is_some());

    // Nothing was in use before: going back leaves nothing in use.
    revert(&component, &store).unwrap();
    assert_eq!(in_use(&component, &store), None);
    revert(&component, &store).unwrap();
    std::fs::remove_dir_all(store).unwrap();
}

// Spec: GUI-CMP-005 (partly: a download of an older release is refused; not offering it is drafts_prereleases_older_releases_and_a_silent_host_offer_nothing)
// Spec: GUI-CMP-009 (partly: the release before is kept and comes back; that it comes back when the new one does not start is the window's flow)
#[tokio::test]
async fn a_newer_download_replaces_the_earlier_one() {
    let signer = Signer::new(4);
    let host = Host::start();
    let component = component(&host, Some(signer.public_key()));
    let store = scratch("replace");
    for tag in ["v0.5.1", "v0.5.2", "v0.5.3"] {
        host.publish(&signer, tag, &archive(tag, tag.as_bytes()));
        download(&component, tag, &store, |_, _| {}).await.unwrap();
        activate(&component, &store, tag).unwrap();
        assert_eq!(in_use(&component, &store).as_deref(), Some(tag));
    }
    // The one in use before is kept to go back to; older ones go.
    assert!(
        !store.join("v0.5.1").exists(),
        "the oldest download is removed"
    );
    assert!(store.join("v0.5.2").is_dir());
    // An older or equal release is never downloaded over a newer one.
    host.publish(&signer, "v0.5.2", &archive("v0.5.2", b"v0.5.2"));
    let refused = download(&component, "v0.5.2", &store, |_, _| {}).await;
    assert!(refused.unwrap_err().contains("not newer"));
    // Activating what is not there changes nothing.
    assert!(activate(&component, &store, "v0.5.4").is_err());
    assert_eq!(in_use(&component, &store).as_deref(), Some("v0.5.3"));
    // Going back: to the one before, once; then nothing is in use.
    revert(&component, &store).unwrap();
    assert_eq!(in_use(&component, &store).as_deref(), Some("v0.5.2"));
    revert(&component, &store).unwrap();
    assert_eq!(in_use(&component, &store), None);
    std::fs::remove_dir_all(store).unwrap();
}

#[test]
fn a_copy_an_earlier_launcher_shipped_is_taken_over() {
    let host_less = Component {
        game: "racer",
        id: "server",
        releases: "https://example.org/racer/releases/latest",
        public_key: None,
        asset: ASSET,
        executable: "Racer.exe",
        file: "RacerServer.exe",
        notices: vec!["LICENSE", BUILD_INFO],
    };
    let root = scratch("adopt");
    let old = root.join("launcher");
    let notices = old.join("racer-server");
    std::fs::create_dir_all(&notices).unwrap();
    let program = b"the v0.5.0 program".to_vec();
    std::fs::write(old.join("Racer.exe"), &program).unwrap();
    std::fs::write(notices.join("LICENSE"), b"MIT").unwrap();
    let info = |tag: &str, bytes: &[u8]| {
        serde_json::to_vec(&serde_json::json!({
            "release": tag, "executable_sha256": sha256(bytes), "dirty_source": false,
        }))
        .unwrap()
    };
    std::fs::write(notices.join(BUILD_INFO), info("v0.5.0", &program)).unwrap();
    let store = root.join("store");
    let dirs = [old.clone(), notices.clone()];

    // Its own build record says which release it is.
    let tag = adopt(&host_less, &store, &old.join("Racer.exe"), &dirs, None).unwrap();
    assert_eq!(tag, "v0.5.0");
    let now = active(&host_less, &store).unwrap();
    assert_eq!(std::fs::read(&now.path).unwrap(), program);
    assert_eq!(std::fs::read(store.join("v0.5.0/LICENSE")).unwrap(), b"MIT");
    assert!(old.join("Racer.exe").is_file(), "the original is left");
    // Again: nothing changes.
    assert_eq!(
        adopt(&host_less, &store, &old.join("Racer.exe"), &dirs, None).unwrap(),
        "v0.5.0"
    );

    // A newer release in use stays.
    let newer = b"the v0.6.0 program".to_vec();
    std::fs::write(old.join("Newer.exe"), &newer).unwrap();
    let only = [old.clone()];
    adopt(
        &host_less,
        &store,
        &old.join("Newer.exe"),
        &only,
        Some(("v0.6.0", &sha256(&newer))),
    )
    .unwrap();
    assert_eq!(in_use(&host_less, &store).as_deref(), Some("v0.6.0"));
    assert_eq!(
        adopt(&host_less, &store, &old.join("Racer.exe"), &dirs, None).unwrap(),
        "v0.6.0"
    );
    assert_eq!(in_use(&host_less, &store).as_deref(), Some("v0.6.0"));

    // Without a record, only the known release's very program is taken.
    let fresh = root.join("fresh");
    assert!(adopt(&host_less, &fresh, &old.join("Racer.exe"), &only, None).is_err());
    assert!(
        adopt(
            &host_less,
            &fresh,
            &old.join("Racer.exe"),
            &only,
            Some(("v0.5.0", &"0".repeat(64)))
        )
        .is_err()
    );
    // A record of another program is refused.
    std::fs::write(notices.join(BUILD_INFO), info("v0.5.0", b"another")).unwrap();
    assert!(adopt(&host_less, &fresh, &old.join("Racer.exe"), &dirs, None).is_err());
    assert_eq!(in_use(&host_less, &fresh), None);
    std::fs::remove_dir_all(root).unwrap();
}

#[test]
fn a_key_is_named_as_minisign_names_it() {
    // The key in games/games.json, as Tauri writes it and as one line.
    let listed = include_str!("../../../games/games.json");
    let games = crate::pin::Games::parse(listed).unwrap();
    let key = games.games[0].components[0].public_key.clone().unwrap();
    assert_eq!(key_id(&key).as_deref(), Some("7B0BCAB0C98BA6E3"));
    assert_eq!(
        key_id("RWTjpovJsMoLe46IqKOQoV4JJETEAngmVQVqAn8mdDz8spZRRVLy9iqt").as_deref(),
        Some("7B0BCAB0C98BA6E3")
    );
    assert_eq!(key_id("not a key"), None);
}

#[tokio::test]
async fn details_say_what_is_in_use_how_it_came_and_what_is_kept() {
    let signer = Signer::new(9);
    let host = Host::start();
    let component = component(&host, Some(signer.public_key()));
    let store = scratch("details");
    let none = details(&component, &store);
    assert_eq!(
        (none.in_use, none.origin, none.previous),
        (None, None, None)
    );
    assert!(none.updatable && none.key_id.is_some());
    // Taken over first, then a download replaces it and keeps it.
    let program = store.with_extension("old");
    std::fs::write(&program, b"v0.5.0").unwrap();
    adopt(
        &component,
        &store,
        &program,
        &[],
        Some(("v0.5.0", &sha256(b"v0.5.0"))),
    )
    .unwrap();
    let taken = details(&component, &store);
    assert_eq!(taken.in_use.as_deref(), Some("v0.5.0"));
    assert_eq!(taken.origin, Some(Origin::TakenOver));
    assert!(taken.installed_utc.as_deref().unwrap().ends_with('Z'));
    host.publish(&signer, "v0.5.1", &archive("v0.5.1", b"v0.5.1"));
    download(&component, "v0.5.1", &store, |_, _| {})
        .await
        .unwrap();
    activate(&component, &store, "v0.5.1").unwrap();
    let now = details(&component, &store);
    assert_eq!(now.in_use.as_deref(), Some("v0.5.1"));
    assert_eq!(now.origin, Some(Origin::Downloaded));
    assert_eq!(now.previous.as_deref(), Some("v0.5.0"));
    assert_eq!(
        now.program,
        Some(store.join("v0.5.1").join("RacerServer.exe"))
    );
    assert_eq!(now.folder, store);
    let _ = std::fs::remove_file(program);
    std::fs::remove_dir_all(store).unwrap();
}

#[tokio::test]
async fn a_component_without_a_key_is_never_looked_up_or_downloaded() {
    let signer = Signer::new(5);
    let host = Host::start();
    host.publish(&signer, "v0.5.1", &archive("v0.5.1", b"program"));
    let component = component(&host, None);
    let store = scratch("no-key");
    let found = check(&component, &store).await.unwrap();
    assert!(!found.updatable);
    assert_eq!(found.latest, None);
    assert!(host.hits.lock().unwrap().is_empty(), "nothing was asked");
    let refused = download(&component, "v0.5.1", &store, |_, _| {}).await;
    assert!(refused.unwrap_err().contains("no key"));
    assert!(host.hits.lock().unwrap().is_empty());
    assert!(!store.exists());
}

// Spec: GUI-CMP-004
#[tokio::test]
async fn a_release_that_fails_any_check_changes_nothing() {
    let signer = Signer::new(6);
    let stranger = Signer::new(7);
    let base = format!("/{REPOSITORY}/releases/download/v0.5.1");
    let good = archive("v0.5.1", b"program");
    type Break = fn(&Host, &Signer, &str, &[u8]);
    let cases: [(&str, Break, &str); 10] = [
        (
            "no longer the latest",
            |host, signer, _, good| host.publish(signer, "v0.5.2", good),
            "no longer the latest",
        ),
        (
            "its files not listed",
            |host, signer, _, good| {
                host.publish(signer, "v0.5.1", good);
                let mut latest: serde_json::Value =
                    serde_json::from_slice(&host.files.lock().unwrap()[LATEST]).unwrap();
                latest["assets"]
                    .as_array_mut()
                    .unwrap()
                    .retain(|asset| asset["name"] != SUMS_SIGNATURE);
                host.put(LATEST, serde_json::to_vec(&latest).unwrap());
            },
            "has no SHA256SUMS.txt.minisig",
        ),
        (
            "a file elsewhere over plain http",
            |host, signer, _, good| {
                host.publish(signer, "v0.5.1", good);
                let mut latest: serde_json::Value =
                    serde_json::from_slice(&host.files.lock().unwrap()[LATEST]).unwrap();
                latest["assets"][2]["browser_download_url"] =
                    format!("http://example.org/{ASSET}").into();
                host.put(LATEST, serde_json::to_vec(&latest).unwrap());
            },
            "has no Racer-windows-x64.zip",
        ),
        (
            "signed by someone else",
            |host, stranger, _, good| host.publish(stranger, "v0.5.1", good),
            "not signed with this component's key",
        ),
        (
            "sums changed after signing",
            |host, _, base, _| {
                host.put(
                    &format!("{base}/{SUMS}"),
                    format!("{}  {ASSET}\n", "0".repeat(64)),
                )
            },
            "not signed with this component's key",
        ),
        (
            "no signature",
            |host, _, base, _| {
                host.files
                    .lock()
                    .unwrap()
                    .remove(&format!("{base}/{SUMS_SIGNATURE}"));
            },
            "answered 404",
        ),
        (
            "archive swapped",
            |host, _, base, _| {
                host.put(
                    &format!("{base}/{ASSET}"),
                    archive("v0.5.1", b"another program"),
                )
            },
            "does not match",
        ),
        (
            "archive for another release",
            |host, signer, _, _| host.publish(signer, "v0.5.1", &archive("v0.5.2", b"program")),
            "is not for v0.5.1",
        ),
        (
            "built from a dirty tree",
            |host, signer, _, _| {
                let info = serde_json::json!({"release": "v0.5.1", "executable_sha256": sha256(b"program"), "dirty_source": true});
                let files: [(&str, &[u8]); 3] = [
                    ("Racer.exe", b"program"),
                    ("LICENSE", b"MIT"),
                    (BUILD_INFO, &serde_json::to_vec(&info).unwrap()),
                ];
                host.publish(signer, "v0.5.1", &zip(&files, false));
            },
            "dirty source tree",
        ),
        (
            "program not the one the build recorded",
            |host, signer, _, _| {
                let info = serde_json::json!({"release": "v0.5.1", "executable_sha256": sha256(b"program"), "dirty_source": false});
                let files: [(&str, &[u8]); 3] = [
                    ("Racer.exe", b"patched"),
                    ("LICENSE", b"MIT"),
                    (BUILD_INFO, &serde_json::to_vec(&info).unwrap()),
                ];
                host.publish(signer, "v0.5.1", &zip(&files, false));
            },
            "does not record the program",
        ),
    ];
    for (name, breakage, expected) in cases {
        let host = Host::start();
        host.publish(&signer, "v0.5.1", &good);
        let other = if name == "signed by someone else" {
            &stranger
        } else {
            &signer
        };
        breakage(&host, other, &base, &good);
        let component = component(&host, Some(signer.public_key()));
        let store = scratch(&format!("refused-{}", name.replace(' ', "-")));
        let error = download(&component, "v0.5.1", &store, |_, _| {})
            .await
            .unwrap_err();
        assert!(error.contains(expected), "{name}: {error}");
        assert!(
            !store.join("v0.5.1").exists(),
            "{name}: nothing is unpacked"
        );
        assert!(activate(&component, &store, "v0.5.1").is_err(), "{name}");
        assert_eq!(in_use(&component, &store), None, "{name}");
        let left: Vec<_> = std::fs::read_dir(&store)
            .map(|dir| dir.flatten().map(|e| e.file_name()).collect())
            .unwrap_or_default();
        assert!(left.is_empty(), "{name}: left {left:?}");
        let _ = std::fs::remove_dir_all(store);
    }
}

// Spec: GUI-CMP-005 (partly: nothing older is offered)
// Spec: GUI-CMP-006 (partly: with nothing installed, any signed release is offered)
#[tokio::test]
async fn drafts_prereleases_older_releases_and_a_silent_host_offer_nothing() {
    let signer = Signer::new(8);
    let host = Host::start();
    let component = component(&host, Some(signer.public_key()));
    let store = scratch("nothing");
    let latest = |patch: serde_json::Value| {
        let mut release =
            serde_json::json!({"tag_name": "v0.5.1", "draft": false, "prerelease": false});
        release
            .as_object_mut()
            .unwrap()
            .extend(patch.as_object().unwrap().clone());
        host.put(LATEST, serde_json::to_vec(&release).unwrap());
    };
    latest(serde_json::json!({}));
    let plain = check(&component, &store).await.unwrap().latest.unwrap();
    // A release without a name, notes or page is named by its tag.
    assert_eq!(
        (plain.title.as_str(), plain.notes.as_str(), plain.url),
        ("v0.5.1", "", None)
    );
    // A page is kept only at an address the launcher may open.
    for (page, kept) in [
        ("https://example.org/racer/v0.5.1", true),
        ("http://example.org/racer/v0.5.1", false),
        ("javascript:alert(1)", false),
    ] {
        latest(serde_json::json!({ "html_url": page }));
        let found = check(&component, &store).await.unwrap().latest.unwrap();
        assert_eq!(found.url.is_some(), kept, "{page}");
    }

    // With nothing installed, any release is offered.
    latest(serde_json::json!({"tag_name": "v0.4.0"}));
    let first = check(&component, &store).await.unwrap().latest.unwrap();
    assert_eq!(first.tag, "v0.4.0");
    // Once v0.5.0 is in use, only newer ones are.
    let program = store.with_extension("program");
    std::fs::write(&program, b"v0.5.0").unwrap();
    adopt(
        &component,
        &store,
        &program,
        &[],
        Some(("v0.5.0", &sha256(b"v0.5.0"))),
    )
    .unwrap();
    for patch in [
        serde_json::json!({"draft": true}),
        serde_json::json!({"prerelease": true}),
        serde_json::json!({"tag_name": "v0.5.0"}),
        serde_json::json!({"tag_name": "v0.4.0"}),
        serde_json::json!({"tag_name": "nightly"}),
    ] {
        latest(patch.clone());
        assert_eq!(
            check(&component, &store).await.unwrap().latest,
            None,
            "{patch}"
        );
    }
    host.put(LATEST, "not json");
    assert!(check(&component, &store).await.is_err());
    host.files.lock().unwrap().clear();
    assert!(check(&component, &store).await.unwrap_err().contains("404"));
    let _ = std::fs::remove_file(program);
    let _ = std::fs::remove_dir_all(store);
}

// Spec: GUI-CMP-001 (partly: the backend takes a game's components from the list only)
#[test]
fn a_component_is_the_lists_with_the_games_package() {
    use super::registry::{Package, component};
    let games = crate::pin::Games::parse(include_str!("../../../games/games.json")).unwrap();
    let (game, listed) = games
        .games
        .iter()
        .find_map(|game| {
            game.components
                .first()
                .map(|c| (game.id.clone(), c.clone()))
        })
        .expect("the list names a game with a component");
    let game: &'static str = Box::leak(game.into_boxed_str());
    let id: &'static str = Box::leak(listed.id.clone().into_boxed_str());
    let package = Package {
        id,
        asset: "A.zip",
        executable: "A.exe",
        file: "Game.exe",
        notices: vec!["LICENSE"],
    };
    let made = component(game, &package).unwrap();
    assert_eq!(made.releases, listed.releases);
    assert_eq!(made.public_key, listed.public_key.as_deref());
    assert_eq!((made.asset, made.file), ("A.zip", "Game.exe"));
    // A component the list does not name for the game is no component.
    let other = Package {
        id: "not-listed",
        ..package.clone()
    };
    assert!(component(game, &other).is_err());
    assert!(component("unlisted", &package).is_err());
}

// Spec: GUI-CMP-013
#[test]
fn each_games_component_has_its_own_folder_and_state() {
    let root = scratch("two-games");
    std::fs::create_dir_all(&root).unwrap();
    let make = |game: &'static str| Component {
        game,
        id: "server",
        releases: "https://example.org/x",
        public_key: None,
        asset: "A.zip",
        executable: "A.exe",
        file: "Server.exe",
        notices: vec![],
    };
    let (racer, kart) = (make("racer"), make("kart"));
    let (racer_store, kart_store) = (store_dir(&root, &racer), store_dir(&root, &kart));
    assert_eq!(racer_store, root.join("games/racer/server"));
    assert_eq!(kart_store, root.join("games/kart/server"));
    for (component, store, tag) in [
        (&racer, &racer_store, "v1.0.0"),
        (&kart, &kart_store, "v2.0.0"),
    ] {
        let program = root.join(format!("{}.bin", component.game));
        std::fs::write(&program, tag).unwrap();
        adopt(
            component,
            store,
            &program,
            &[],
            Some((tag, &sha256(tag.as_bytes()))),
        )
        .unwrap();
    }
    // Going back in one leaves the other as it was.
    revert(&racer, &racer_store).unwrap();
    assert_eq!(in_use(&racer, &racer_store), None);
    assert_eq!(in_use(&kart, &kart_store).as_deref(), Some("v2.0.0"));
    std::fs::remove_dir_all(root).unwrap();
}

// Spec: GUI-CMP-010 (partly: an earlier copy's folders that are left empty go too)
#[test]
fn taking_over_removes_the_copy_and_tidies_its_empty_folders() {
    use super::registry::{Legacy, take_over};
    let root = scratch("take-over");
    let component = Component {
        game: "racer",
        id: "server",
        releases: "https://example.org/x",
        public_key: None,
        asset: "A.zip",
        executable: "A.exe",
        file: "Server.exe",
        notices: vec![],
    };
    let old = root.join("launcher/games/racer/server");
    std::fs::create_dir_all(&old).unwrap();
    std::fs::write(old.join("Server.exe"), b"v1").unwrap();
    let copy = Legacy {
        program: old.join("Server.exe"),
        notice_dirs: vec![old.clone()],
        remove: vec![old.clone()],
        tidy: vec![
            root.join("launcher/games/racer"),
            root.join("launcher/games"),
        ],
        known: Some(("v1.0.0".into(), sha256(b"v1"))),
    };
    let store = root.join("store");
    assert!(take_over(&component, &store, &[copy], None).is_empty());
    assert_eq!(in_use(&component, &store).as_deref(), Some("v1.0.0"));
    assert!(!root.join("launcher/games").exists());
    assert!(root.join("launcher").is_dir());
    std::fs::remove_dir_all(root).unwrap();
}
