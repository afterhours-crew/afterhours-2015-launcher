//! Local, bounded diagnostics. Each launcher process owns its files; a held
//! marker lock distinguishes a live second launcher from an interrupted run.
#[cfg(windows)]
pub(crate) mod webview;

use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File, OpenOptions},
    io::{self, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{SystemTime, UNIX_EPOCH},
};

const LIMIT: u64 = 256 * 1024;
const KEEP: usize = 8;
static JOURNAL: OnceLock<Journal> = OnceLock::new();
static BUILD: OnceLock<String> = OnceLock::new();
static WARNING: Mutex<Option<String>> = Mutex::new(None);

pub fn write_error(error: impl std::fmt::Display) {
    if let Ok(mut warning) = WARNING.lock()
        && warning.is_none()
    {
        *warning = Some(error.to_string());
    }
}

struct Journal {
    dir: PathBuf,
    run: String,
    marker: Mutex<Option<File>>,
    writer: Mutex<()>,
}

#[derive(Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Requested,
    Accepted,
    Observed,
    Handoff,
    Finished,
    Failed,
    Cancelled,
    Interrupted,
}

#[derive(Default, Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct Fields {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub game: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub origin_run: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub operation: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub to_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub phase: Option<Phase>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attempt: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub session: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stage: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub requested_profile: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub effective_profile: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub profile_known: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub screen: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub location: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub elapsed_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exit_code: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retries: Option<u32>,
}

impl Fields {
    /// Attempt IDs are scoped to a launcher run. The prefix separates native
    /// requests from the UUIDs allocated by the window.
    pub(crate) fn native_request(operation: &str, game: &str, stage: &str) -> Self {
        use std::sync::atomic::{AtomicU64, Ordering};
        static NEXT: AtomicU64 = AtomicU64::new(1);
        Self {
            attempt: Some(format!("native-{}", NEXT.fetch_add(1, Ordering::Relaxed))),
            operation: Some(operation.into()),
            game: Some(game.into()),
            phase: Some(Phase::Requested),
            stage: Some(stage.into()),
            ..Self::default()
        }
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Entry {
    schema: u8,
    utc: String,
    at_ms: u64,
    run: String,
    build: String,
    event: String,
    #[serde(flatten)]
    fields: Fields,
}

fn stem(name: &str) -> bool {
    name.len() <= 50 && !name.is_empty() && name.bytes().all(|c| c.is_ascii_digit() || c == b'-')
}

impl Journal {
    fn open(dir: PathBuf) -> io::Result<Self> {
        fs::create_dir_all(&dir)?;
        let gate = OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(dir.join("journal.lock"))?;
        gate.lock()?;
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let run = format!("{now:020}-{}", std::process::id());
        let marker = File::create_new(dir.join(format!("{run}.active")))?;
        marker.lock()?;
        let journal = Self {
            dir,
            run,
            marker: Mutex::new(Some(marker)),
            writer: Mutex::new(()),
        };
        let mut segments = Vec::new();
        for entry in fs::read_dir(&journal.dir)? {
            let path = entry?.path();
            let Some(id) = path
                .file_stem()
                .and_then(|s| s.to_str())
                .filter(|s| stem(s))
            else {
                continue;
            };
            if id == journal.run {
                continue;
            }
            if path.extension().is_some_and(|s| s == "active") {
                let old = match OpenOptions::new().write(true).open(&path) {
                    Ok(file) => file,
                    Err(e) if e.kind() == io::ErrorKind::NotFound => continue,
                    Err(e) => return Err(e),
                };
                if old.try_lock().is_ok() {
                    drop(old);
                    let entries = journal.entries()?;
                    for request in pending_operations(&entries, id) {
                        journal.write_entry(
                            id,
                            "operation.interrupted",
                            Fields {
                                attempt: request.fields.attempt.clone(),
                                game: request.fields.game.clone(),
                                operation: request.fields.operation.clone(),
                                phase: Some(Phase::Interrupted),
                                reason: Some(
                                    "Launcher exited before an outcome was recorded".into(),
                                ),
                                ..Default::default()
                            },
                            &request.build,
                        )?;
                    }
                    journal.append(
                        "launcher.interrupted",
                        Fields {
                            origin_run: Some(id.to_owned()),
                            ..Default::default()
                        },
                    )?;
                    fs::remove_file(path)?;
                }
            } else if path.extension().is_some_and(|s| s == "jsonl") {
                segments.push(path);
            }
        }
        segments.retain(|p| !p.with_extension("active").exists());
        segments.sort();
        for path in segments.iter().rev().skip(KEEP - 1) {
            fs::remove_file(path)?;
            let previous = path.with_extension("previous");
            if previous.exists() {
                fs::remove_file(previous)?;
            }
        }
        Ok(journal)
    }
    fn append(&self, event: &str, fields: Fields) -> io::Result<()> {
        let _guard = self
            .writer
            .lock()
            .map_err(|_| io::Error::other("journal lock unavailable"))?;
        self.write_entry(&self.run, event, fields, build())
    }

    fn write_entry(&self, run: &str, event: &str, fields: Fields, build: &str) -> io::Result<()> {
        let path = self.dir.join(format!("{run}.jsonl"));
        if fs::metadata(&path).is_ok_and(|m| m.len() >= LIMIT) {
            let previous = path.with_extension("previous");
            if previous.exists() {
                fs::remove_file(&previous)?;
            }
            fs::rename(&path, previous)?;
        }
        let entry = Entry {
            schema: 1,
            utc: crate::time::utc(SystemTime::now()).unwrap_or_default(),
            at_ms: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as u64,
            run: run.into(),
            build: build.into(),
            event: event.into(),
            fields,
        };
        let mut line = serde_json::to_vec(&entry)?;
        line.push(b'\n');
        let mut file = OpenOptions::new()
            .create(true)
            .read(true)
            .append(true)
            .open(path)?;
        if run != self.run && file.metadata()?.len() > 0 {
            // An interrupted process can leave half of its final JSON record on disk.
            file.seek(SeekFrom::End(-1))?;
            let mut last = [0];
            file.read_exact(&mut last)?;
            if last[0] != b'\n' {
                file.write_all(b"\n")?;
            }
        }
        file.write_all(&line)
    }

    fn entries(&self) -> io::Result<Vec<Entry>> {
        let mut files = Vec::new();
        for entry in fs::read_dir(&self.dir)? {
            let path = entry?.path();
            if let Some(id) = path
                .file_stem()
                .and_then(|s| s.to_str())
                .filter(|s| stem(s))
                && let Some(ext @ ("previous" | "jsonl")) =
                    path.extension().and_then(|s| s.to_str())
            {
                files.push((id.to_owned(), ext == "jsonl", path));
            }
        }
        files.sort();
        let mut entries = Vec::new();
        for (run, _, path) in files {
            let file = match File::open(path) {
                Ok(file) => file,
                Err(e) if e.kind() == io::ErrorKind::NotFound => continue,
                Err(e) => return Err(e),
            };
            // Rotation checks before appending, so allow one final bounded record.
            let mut data = Vec::new();
            file.take(LIMIT + 16 * 1024).read_to_end(&mut data)?;
            entries.extend(
                data.split(|b| *b == b'\n')
                    .filter_map(|line| serde_json::from_slice::<Entry>(line).ok())
                    .filter(|e| e.schema == 1 && e.run == run && valid(&e.event, &e.fields)),
            );
        }
        entries.sort_by_key(|e| e.at_ms);
        Ok(entries)
    }
}

/// Only unresolved requests have an inferred outcome. Evidence after observation
/// (or installer handoff) belongs to its producer.
fn pending_operations<'a>(entries: &'a [Entry], run: &str) -> Vec<&'a Entry> {
    let mut pending = std::collections::BTreeMap::new();
    for entry in entries.iter().filter(|e| e.run == run) {
        let Some(id) = entry.fields.attempt.as_deref() else {
            continue;
        };
        match entry.fields.phase {
            Some(Phase::Requested) => {
                pending.insert(id, entry);
            }
            None | Some(Phase::Accepted) => (),
            Some(_) => {
                pending.remove(id);
            }
        }
    }
    pending.into_values().collect()
}

fn build() -> &'static str {
    BUILD
        .get()
        .map(String::as_str)
        .unwrap_or(env!("CARGO_PKG_VERSION"))
}

pub fn init(home: &Path) {
    match Journal::open(home.join("diagnostics")) {
        Ok(j) => {
            let history = j.entries().unwrap_or_default();
            let update = history.iter().rev().find(|e| {
                matches!(
                    e.event.as_str(),
                    "launcher.started" | "update.installing" | "update.installed" | "update.failed"
                )
            });
            let _ = JOURNAL.set(j);
            if let Some(entry) = update
                .filter(|e| matches!(e.event.as_str(), "update.installing" | "update.installed"))
            {
                record(
                    "update.reopened",
                    Fields {
                        origin_run: Some(entry.run.clone()),
                        to_version: entry.fields.to_version.clone(),
                        attempt: entry.fields.attempt.clone(),
                        operation: entry.fields.operation.clone(),
                        reason:
                            Some(
                                if entry.fields.to_version.as_deref()
                                    == Some(env!("CARGO_PKG_VERSION"))
                                {
                                    "target version running"
                                } else {
                                    "different version running"
                                }
                                .into(),
                            ),
                        ..Default::default()
                    },
                );
            }
            std::thread::spawn(|| {
                use sha2::{Digest, Sha256};
                if let Ok(mut file) = std::env::current_exe().and_then(File::open) {
                    let mut hash = Sha256::new();
                    if io::copy(&mut file, &mut hash).is_ok() {
                        let id = format!("{}+{:x}", env!("CARGO_PKG_VERSION"), hash.finalize());
                        let _ = BUILD.set(id);
                        record("launcher.identity", Fields::default());
                    }
                }
            });
            #[cfg(windows)]
            watch_webview_reports(home.join("EBWebView/Crashpad/reports"), &history);
            record(
                "launcher.started",
                Fields {
                    stage: Some(
                        if cfg!(debug_assertions) {
                            "debug"
                        } else {
                            "release"
                        }
                        .into(),
                    ),
                    ..Default::default()
                },
            );
        }
        Err(e) => write_error(e),
    }
}
// WebView2 owns these files. Read only report IDs and modification times, never dump bytes.
#[cfg(windows)]
fn watch_webview_reports(dir: PathBuf, history: &[Entry]) {
    let mut known: std::collections::BTreeSet<String> = history
        .iter()
        .filter(|e| e.event == "webview.crashreport")
        .filter_map(|e| e.fields.location.clone())
        .collect();
    std::thread::spawn(move || {
        loop {
            if let Ok(files) = fs::read_dir(&dir) {
                let mut seen = std::collections::BTreeSet::new();
                for entry in files.flatten() {
                    let path = entry.path();
                    if path.extension().is_none_or(|e| e != "dmp") {
                        continue;
                    }
                    let Some(id) = path.file_stem().and_then(|s| s.to_str()).filter(|s| {
                        s.len() == 36 && s.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-')
                    }) else {
                        continue;
                    };
                    seen.insert(id.to_owned());
                    if !known.contains(id) {
                        let when = entry
                            .metadata()
                            .and_then(|m| m.modified())
                            .ok()
                            .and_then(crate::time::utc);
                        record(
                            "webview.crashreport",
                            Fields {
                                location: Some(id.into()),
                                stage: when,
                                ..Default::default()
                            },
                        );
                    }
                }
                known = seen;
            }
            std::thread::sleep(std::time::Duration::from_secs(30));
        }
    });
}
/// A hand-edited profile setting can contain a filesystem path instead of a display name.
fn profile_labels(fields: &mut Fields) {
    for name in [&mut fields.requested_profile, &mut fields.effective_profile]
        .into_iter()
        .flatten()
    {
        if name.contains(['/', '\\']) {
            *name = "[profile path omitted]".into();
        }
    }
}

pub fn record(event: &str, mut fields: Fields) {
    profile_labels(&mut fields);
    if valid(event, &fields)
        && let Some(j) = JOURNAL.get()
        && let Err(e) = j.append(event, fields)
    {
        write_error(e);
    }
}
pub fn panic_location(location: String) {
    // A panic can originate while this thread already holds the journal lock.
    if let Some(j) = JOURNAL.get()
        && let Ok(_guard) = j.writer.try_lock()
    {
        let _ = j.write_entry(
            &j.run,
            "launcher.panic",
            Fields {
                location: Some(location),
                ..Default::default()
            },
            build(),
        );
    }
}
pub fn stage(event: &str, stage: &str) {
    record(
        event,
        Fields {
            stage: Some(stage.into()),
            ..Default::default()
        },
    );
}
pub fn close() {
    if let Some(j) = JOURNAL.get() {
        record("launcher.closed", Fields::default());
        if let Ok(mut marker) = j.marker.lock() {
            let path = j.dir.join(format!("{}.active", j.run));
            if let Err(e) = fs::remove_file(path) {
                write_error(e);
            }
            marker.take();
        }
    }
}

#[tauri::command]
pub fn diagnostic_event(event: String, fields: Fields) -> Result<(), String> {
    if !valid(&event, &fields) {
        return Err("Invalid diagnostic event".into());
    }
    record(&event, fields);
    Ok(())
}

fn valid(event: &str, fields: &Fields) -> bool {
    let strings = [
        &fields.game,
        &fields.origin_run,
        &fields.operation,
        &fields.from_version,
        &fields.to_version,
        &fields.attempt,
        &fields.session,
        &fields.stage,
        &fields.reason,
        &fields.server,
        &fields.server_version,
        &fields.requested_profile,
        &fields.effective_profile,
        &fields.screen,
        &fields.location,
    ];
    event.len() <= 48
        && event.contains('.')
        && event
            .split('.')
            .all(|part| !part.is_empty() && part.bytes().all(|c| c.is_ascii_lowercase()))
        && (fields.phase.is_none() || (fields.operation.is_some() && fields.attempt.is_some()))
        && strings
            .into_iter()
            .flatten()
            .all(|s| s.len() <= 256 && !s.chars().any(char::is_control))
}
#[tauri::command]
pub fn diagnostic_warning() -> Option<String> {
    WARNING.lock().ok()?.clone()
}

#[tauri::command]
pub fn diagnostic_report(
    operation: Option<String>,
    game: Option<String>,
) -> Result<Option<String>, String> {
    let j = JOURNAL.get().ok_or("Diagnostics unavailable")?;
    let entries = j.entries().map_err(|e| e.to_string())?;
    report(&entries, operation.as_deref(), game.as_deref())
}
fn report(
    entries: &[Entry],
    operation: Option<&str>,
    game: Option<&str>,
) -> Result<Option<String>, String> {
    let failed_only = operation.is_some();
    let failure = entries
        .iter()
        .enumerate()
        .filter(|(_, e)| {
            matches!(e.fields.phase, Some(Phase::Failed | Phase::Interrupted))
                && e.fields.operation.as_deref() == operation
                && game.is_none_or(|id| e.fields.game.as_deref() == Some(id))
                && e.fields.attempt.is_some()
        })
        .max_by_key(|(i, e)| (e.at_ms, *i))
        .map(|(_, e)| e);
    if failed_only && failure.is_none() {
        return Ok(None);
    }
    let mut lines = Vec::new();
    for e in entries
        .iter()
        .rev()
        .filter(|e| {
            !failed_only
                || failure.is_some_and(|f| e.run == f.run && e.fields.attempt == f.fields.attempt)
        })
        .take(if failed_only { 100 } else { 150 })
    {
        lines.push(serde_json::to_string(e).map_err(|e| e.to_string())?);
    }
    lines.reverse();
    Ok(Some(lines.join("\n")))
}

#[cfg(test)]
mod tests {
    use super::*;
    struct Scratch(PathBuf);
    impl Scratch {
        fn new() -> Self {
            let mut random = [0u8; 8];
            getrandom::getrandom(&mut random).unwrap();
            Self(std::env::temp_dir().join(format!(
                "afterhours-diag-{:016x}",
                u64::from_le_bytes(random)
            )))
        }
    }
    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn attempt(id: &str) -> Fields {
        Fields {
            attempt: Some(id.into()),
            operation: Some("launch".into()),
            phase: Some(Phase::Requested),
            ..Default::default()
        }
    }
    #[test]
    fn report_survives_reopen_and_filters_other_attempts() {
        let dir = Scratch::new();
        let first = Journal::open(dir.0.clone()).unwrap();
        first
            .append(
                "launch.request",
                Fields {
                    requested_profile: Some("Remastered".into()),
                    effective_profile: Some("UNITE".into()),
                    ..attempt("one")
                },
            )
            .unwrap();
        first
            .append(
                "launch.failed",
                Fields {
                    reason: Some("pack mismatch".into()),
                    phase: Some(Phase::Failed),
                    ..attempt("one")
                },
            )
            .unwrap();
        first.append("launch.request", attempt("two")).unwrap();
        let second = Journal::open(dir.0.clone()).unwrap();
        assert!(
            !second
                .entries()
                .unwrap()
                .iter()
                .any(|e| e.event == "launcher.interrupted")
        );
        let copied = report(&second.entries().unwrap(), Some("launch"), None)
            .unwrap()
            .unwrap();
        assert!(
            copied.contains("Remastered")
                && copied.contains("UNITE")
                && copied.contains("pack mismatch")
        );
        assert!(!copied.contains("two"));
        OpenOptions::new()
            .append(true)
            .open(dir.0.join(format!("{}.jsonl", first.run)))
            .unwrap()
            .write_all(b"{\"event\":\"partial\xff")
            .unwrap();
        drop(first);
        let reopened = Journal::open(dir.0.clone()).unwrap();
        let entries = reopened.entries().unwrap();
        assert_eq!(
            entries
                .iter()
                .filter(|e| e.event == "launcher.interrupted")
                .count(),
            1
        );
        let copied = report(&entries, Some("launch"), None).unwrap().unwrap();
        assert!(copied.contains("two") && copied.contains("before an outcome"));
    }
    #[test]
    fn recovery_and_reports_are_scoped_by_operation_and_game() {
        let dir = Scratch::new();
        let first = Journal::open(dir.0.clone()).unwrap();
        for (id, operation, game, phase) in [
            ("first", "launch", Some("game-a"), Phase::Accepted),
            ("second", "launch", Some("game-b"), Phase::Observed),
            ("third", "backup", Some("game-b"), Phase::Accepted),
            ("fourth", "update", None, Phase::Handoff),
        ] {
            let context = Fields {
                operation: Some(operation.into()),
                game: game.map(str::to_owned),
                ..attempt(id)
            };
            first.append("action.request", context.clone()).unwrap();
            first
                .append(
                    "action.progress",
                    Fields {
                        phase: Some(phase),
                        ..context
                    },
                )
                .unwrap();
        }
        drop(first);
        let reopened = Journal::open(dir.0.clone()).unwrap();
        let history = reopened.entries().unwrap();
        for (operation, game, id) in [("launch", "game-a", "first"), ("backup", "game-b", "third")]
        {
            let rows = report(&history, Some(operation), Some(game))
                .unwrap()
                .unwrap();
            assert_eq!(rows.lines().count(), 3);
            assert!(rows.lines().all(|line| {
                serde_json::from_str::<Entry>(line)
                    .unwrap()
                    .fields
                    .attempt
                    .as_deref()
                    == Some(id)
            }));
        }
        assert!(
            report(&history, Some("launch"), Some("game-b"))
                .unwrap()
                .is_none()
        );
        assert!(report(&history, Some("update"), None).unwrap().is_none());
    }

    #[test]
    fn schema_fields_round_trip_and_unknown_payloads_stay_out_of_reports() {
        use serde_json::{Value, json};
        let spec: Value =
            serde_json::from_str(include_str!("../../docs/diagnostic-event-v1.schema.json"))
                .unwrap();
        let mut sample = json!({"schema":1,"run":"100-2","build":"1","utc":"1970-01-01T00:00:00Z","at_ms":0,"event":"backup.request"});
        for (name, definition) in spec["properties"].as_object().unwrap() {
            if sample.get(name).is_some() {
                continue;
            }
            sample[name] = if name == "phase" {
                json!("requested")
            } else if definition["type"] == "boolean" {
                json!(true)
            } else if definition["type"] == "integer" {
                json!(1)
            } else {
                json!("value")
            };
        }
        let entry: Entry = serde_json::from_value(sample.clone()).unwrap();
        assert_eq!(serde_json::to_value(entry).unwrap(), sample);
        assert!(serde_json::from_value::<Fields>(json!({"token":"private"})).is_err());
        let mut fields = Fields {
            requested_profile: Some(r"C:\Users\private\mods".into()),
            ..Default::default()
        };
        profile_labels(&mut fields);
        assert_eq!(
            fields.requested_profile.as_deref(),
            Some("[profile path omitted]")
        );
        let dir = Scratch::new();
        let journal = Journal::open(dir.0.clone()).unwrap();
        let path = dir.0.join(format!("{}.jsonl", journal.run));
        sample["run"] = json!(journal.run);
        let mut future = sample.clone();
        future["schema"] = json!(2);
        let mut unknown = sample.clone();
        unknown["token"] = json!("private");
        fs::write(path, format!("{sample}\n{future}\n{unknown}\n")).unwrap();
        assert_eq!(journal.entries().unwrap().len(), 1);
    }

    #[test]
    fn rotation_keeps_recent_history_and_ignores_a_torn_line() {
        let dir = Scratch::new();
        let j = Journal::open(dir.0.clone()).unwrap();
        let path = dir.0.join(format!("{}.jsonl", j.run));
        fs::write(&path, vec![b'x'; LIMIT as usize]).unwrap();
        j.append("ui.ready", Fields::default()).unwrap();
        let entries = j.entries().unwrap();
        assert_eq!(entries.len(), 1);
        assert!(path.with_extension("previous").is_file());
        assert_eq!(report(&entries, Some("launch"), None).unwrap(), None);
        assert!(
            report(&entries, None, None)
                .unwrap()
                .unwrap()
                .contains("ui.ready")
        );
    }
}
