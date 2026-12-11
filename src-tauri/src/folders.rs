//! Shared file-manager handoff. Callers resolve their own permitted destinations.
use crate::diagnostics::{self, Fields, Phase};
use std::{path::PathBuf, time::Instant};

pub(crate) async fn open(
    game: &str,
    source: &'static str,
    resolve: impl FnOnce() -> Result<PathBuf, String> + Send + 'static,
) -> Result<(), String> {
    let start = Instant::now();
    let request = Fields::native_request("folder", game, source);
    diagnostics::record("folder.request", request.clone());
    let result = tauri::async_runtime::spawn_blocking(move || {
        let path = resolve()?;
        let metadata = path
            .metadata()
            .map_err(|e| format!("{}: {e}", path.display()))?;
        if !metadata.is_dir() {
            return Err(format!("{} is not a folder.", path.display()));
        }
        open_directory(path)
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|result| result);
    let (event, phase) = if result.is_ok() {
        ("folder.handoff", Phase::Handoff)
    } else {
        ("folder.failed", Phase::Failed)
    };
    diagnostics::record(
        event,
        Fields {
            phase: Some(phase),
            elapsed_ms: Some(start.elapsed().as_millis() as u64),
            ..request
        },
    );
    result
}

#[cfg(windows)]
fn open_directory(path: PathBuf) -> Result<(), String> {
    let windows = std::env::var_os("SystemRoot").ok_or("Windows directory is unavailable.")?;
    let path = std::path::absolute(path).map_err(|e| e.to_string())?;
    std::process::Command::new(PathBuf::from(windows).join("explorer.exe"))
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not open File Explorer: {e}"))
}

#[cfg(not(windows))]
fn open_directory(path: PathBuf) -> Result<(), String> {
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|e| e.to_string())
}
