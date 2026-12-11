//! Only typed session facts and a redacted server timeline leave the game module.
//! Free-form messages, paths, request files, dumps and account data stay out.
use super::{AppState, ID, cli::CliResult, reads, server, settings::Settings};
use crate::support::{Evidence, SESSION_LIMIT, Session};
use futures_util::{FutureExt, future::BoxFuture};
use serde_json::{Value, json};
use tauri::{AppHandle, Manager};

fn timestamp(s: &str) -> bool {
    (20..=30).contains(&s.len())
        && s.as_bytes().get(10) == Some(&b'T')
        && s.ends_with('Z')
        && s.bytes()
            .all(|b| b.is_ascii_digit() || b"-T:.Z".contains(&b))
}
fn choice(value: &Value, known: &[&str]) -> Value {
    json!(value.as_str().filter(|v| known.contains(v)))
}
fn summary(s: &Value, version: Option<&str>) -> Value {
    let mut result = json!({
        "id":s["id"], "installed_server_version":version,
        "action":choice(&s["action"], &["start","serve","setup"]),
        "state":choice(&s["state"], &["preparing","starting","activation","ready","stopping","finished","failed","interrupted"]),
        "crash_dumps":s["crash_dumps"].as_array().map(Vec::len),
        "unsupported_requests":s["server_log"]["unsupported_total"].as_u64(),
        "files":s["files"].as_array().into_iter().flatten().filter_map(|f| {
            let name=f["name"].as_str().filter(|n|reads::SESSION_FILES.contains(n))?;
            Some(json!({"name":name,"bytes":f["bytes"].as_u64(),"truncated":f["truncated"].as_bool()}))
        }).collect::<Vec<_>>(),
    });
    for key in ["started_utc", "ended_utc"] {
        result[key] = json!(s[key].as_str().filter(|v| timestamp(v)));
    }
    for level in ["error", "warn", "info", "debug", "trace", "other"] {
        result["server_log_levels"][level] = json!(s["server_log"]["levels"][level].as_u64());
    }
    result
}
/// Only emit timestamp, severity and recognized event classes. A server can
/// put a token, profile path, account name or packet contents anywhere else.
fn timeline(text: &str) -> String {
    use std::fmt::Write;
    let mut out = String::new();
    let mut unparsed = 0;
    for line in text.lines() {
        let mut words = line.split_ascii_whitespace();
        let (Some(time), Some(level)) = (words.next(), words.next()) else {
            unparsed += 1;
            continue;
        };
        if !timestamp(time) || !["ERROR", "WARN", "INFO", "DEBUG", "TRACE"].contains(&level) {
            unparsed += 1;
            continue;
        }
        let class = [
            "unsupported operation received",
            "handshake accepted",
            "listening",
            "missed deadline",
            "connection refused",
            "timed out",
            "failed to bind",
            "permission denied",
            "stopped",
        ]
        .into_iter()
        .find(|class| line.contains(class))
        .unwrap_or("event");
        let _ = writeln!(out, "{time} {level} {class}");
    }
    if unparsed > 0 {
        let _ = writeln!(out, "Unstructured lines omitted: {unparsed}");
    }
    out
}

async fn evidence(
    settings: Settings,
    id: String,
    session: Value,
    version: Option<String>,
) -> Evidence {
    let mut result = Evidence::default();
    result.files.push((
        "summary.json".into(),
        summary(&session, version.as_deref())
            .to_string()
            .into_bytes(),
    ));
    let file = "server.stderr.log";
    if let Some(record) = session["files"]
        .as_array()
        .and_then(|fs| fs.iter().find(|f| f["name"] == file))
    {
        match reads::file_text(&settings, id, file.into()).await {
            Ok(raw) => {
                result.files.push((
                    "server-timeline.log".into(),
                    timeline(&raw.text).into_bytes(),
                ));
                if raw.truncated || record["truncated"] == true {
                    result.missing.push(format!("{file}: truncated"));
                }
            }
            Err(_) => result.missing.push(format!("{file}: unreadable")),
        }
    } else {
        result.missing.push(format!("{file}: not recorded"));
    }
    result
}

pub(super) fn sessions(app: AppHandle) -> BoxFuture<'static, Result<Vec<Session>, String>> {
    async move {
        let settings = app.state::<AppState>().settings();
        if !settings.first_run_done {
            return Ok(Vec::new());
        }
        let list = match reads::session_list(&settings).await? {
            CliResult::Ok { value } => value,
            CliResult::Error { message, .. } => return Err(message),
        };
        let version = settings.server.is_none().then(server::in_use_tag).flatten();
        let sessions = list["sessions"]
            .as_array()
            .ok_or("Malformed session list")?;
        Ok(sessions
            .iter()
            .filter_map(|s| {
                let id = s["id"]
                    .as_str()
                    .filter(|v| reads::is_session_id(v))?
                    .to_owned();
                Some(Session {
                    game: ID,
                    started: s["started_utc"]
                        .as_str()
                        .filter(|s| timestamp(s))
                        .map(String::from),
                    read: evidence(settings.clone(), id.clone(), s.clone(), version.clone())
                        .boxed(),
                    id,
                })
            })
            .take(SESSION_LIMIT)
            .collect())
    }
    .boxed()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn free_text_and_unknown_fields_stay_out_of_export() {
        let s = json!({"id":"test","state":"private","directory":"private","started_utc":"private","message":"private","files":[{"name":"private"},{"name":"status.json","token":"private"}]});
        let safe = summary(&s, None).to_string();
        assert!(!safe.contains("private"));
        assert!(safe.contains("status.json"));
        assert_eq!(
            timeline("2026-10-18T08:18:59.657Z WARN module: timed out account=private\nprivate"),
            "2026-10-18T08:18:59.657Z WARN timed out\nUnstructured lines omitted: 1\n"
        );
    }
}
