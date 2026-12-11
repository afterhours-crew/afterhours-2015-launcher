// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

//! The component API: how a game hands its components to the launcher
//! (docs/GAME-MODULES.md, "The component API"; specs/components).
//!
//! A game registers each component the game list names for it, once, as its
//! backend starts: how its release is packed ([`Package`]) and its own
//! [`Hooks`]. Where the releases come from and the key they are signed with
//! are the list's. From then on the launcher owns the rest for every game:
//! the store, taking over earlier copies, the commands the window calls
//! (checking, downloading with progress, switching, going back, details),
//! and the rules of all of them. A game never downloads, unpacks or
//! switches a component itself.

use super::{Component, Details, adopt, details, store_dir};
use crate::pin;
use serde::Serialize;
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, OnceLock, RwLock},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, Runtime};

/// How a component's release is packed, as its game says: the ZIP asset,
/// the program inside it, the program's name once installed, and the other
/// files kept beside it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Package {
    pub id: &'static str,
    pub asset: &'static str,
    pub executable: &'static str,
    pub file: &'static str,
    pub notices: Vec<&'static str>,
}

/// A copy of a component installed some other way, which the launcher takes
/// over into its store when it can tell which release it is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Legacy {
    pub program: PathBuf,
    /// Where its notices and its `build-info.json` may be.
    pub notice_dirs: Vec<PathBuf>,
    /// What goes once it is taken over.
    pub remove: Vec<PathBuf>,
    /// Folders removed afterwards when nothing is left in them.
    pub tidy: Vec<PathBuf>,
    /// A release tag and its program's SHA-256 it may be, without a record.
    pub known: Option<(String, String)>,
}

/// What runs as the component now, when the game knows: the store's release
/// (`Downloaded`), a copy left beside the launcher it could not take over
/// (`Earlier`), or a development build (`Override`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Source {
    Downloaded,
    Earlier,
    Override,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Running {
    pub source: Source,
    pub path: PathBuf,
}

/// What only the game knows about its component.
pub trait Hooks: Send + Sync + 'static {
    /// Whether the component may be replaced now; why not, when not (a
    /// session uses it).
    fn may_replace(&self, _app: &AppHandle) -> Result<(), String> {
        Ok(())
    }
    /// Copies installed some other way, most recent layout first.
    fn legacy(&self) -> Vec<Legacy> {
        Vec::new()
    }
    /// What runs now: `Ok(None)` when the store's release is all there is,
    /// `Err` when nothing can run.
    fn running(&self) -> Result<Option<Running>, String> {
        Ok(None)
    }
}

struct Entry {
    component: Component,
    store: PathBuf,
    hooks: Box<dyn Hooks>,
}

/// The registered components, by game and component id.
type Registry = RwLock<HashMap<(String, String), Arc<Entry>>>;

fn registry() -> &'static Registry {
    static REGISTRY: OnceLock<Registry> = OnceLock::new();
    REGISTRY.get_or_init(RwLock::default)
}

/// A component the list names: game, id, name, releases address, key.
type Listed = (String, String, String, String, Option<String>);

/// The game list's entry for a component: its name, releases address and
/// key, leaked once so a [`Component`] can keep them.
fn listed(game: &str, id: &str) -> Option<(&'static str, &'static str, Option<&'static str>)> {
    static LIST: OnceLock<Vec<Listed>> = OnceLock::new();
    let list = LIST.get_or_init(|| {
        pin::Games::parse(include_str!("../../../games/games.json"))
            .map(|games| {
                games
                    .games
                    .into_iter()
                    .flat_map(|game| {
                        game.components
                            .into_iter()
                            .map(move |c| (game.id.clone(), c.id, c.name, c.releases, c.public_key))
                    })
                    .collect()
            })
            .unwrap_or_default()
    });
    let (_, _, name, releases, key) = list.iter().find(|(g, c, ..)| g == game && c == id)?;
    let leak = |text: &str| -> &'static str { Box::leak(text.to_owned().into_boxed_str()) };
    Some((leak(name), leak(releases), key.as_deref().map(leak)))
}

/// The component `package` of `game`, as the list and the game describe it.
pub fn component(game: &'static str, package: &Package) -> Result<Component, String> {
    let (_, releases, public_key) = listed(game, package.id).ok_or_else(|| {
        format!(
            "games/games.json lists no component \"{}\" for {game}.",
            package.id
        )
    })?;
    Ok(Component {
        game,
        id: package.id,
        releases,
        public_key,
        asset: package.asset,
        executable: package.executable,
        file: package.file,
        notices: package.notices.clone(),
    })
}

/// Take over each copy in `copies` that is a release the store can tell,
/// then remove it; what could not be done, for the log. `me` is this
/// executable, never taken.
pub fn take_over(
    component: &Component,
    store: &Path,
    copies: &[Legacy],
    me: Option<&Path>,
) -> Vec<String> {
    let mut problems = Vec::new();
    for copy in copies {
        if !copy.program.is_file()
            || me.is_some_and(|me| copy.program.canonicalize().ok().as_deref() == Some(me))
        {
            continue;
        }
        let known = copy
            .known
            .as_ref()
            .map(|(tag, sha)| (tag.as_str(), sha.as_str()));
        match adopt(component, store, &copy.program, &copy.notice_dirs, known) {
            Ok(_) => {
                for path in &copy.remove {
                    let gone = if path.is_dir() {
                        std::fs::remove_dir_all(path)
                    } else {
                        std::fs::remove_file(path)
                    };
                    if let Err(e) = gone
                        && e.kind() != std::io::ErrorKind::NotFound
                    {
                        problems.push(format!("{}: {e}", path.display()));
                    }
                }
            }
            Err(e) => problems.push(format!("{}: {e}", copy.program.display())),
        }
    }
    for copy in copies {
        for dir in &copy.tidy {
            let _ = std::fs::remove_dir(dir);
        }
    }
    problems
}

/// Register a component of `game`: its store is
/// `<launcher's folder>/games/<game>/<id>`, and copies the game's hooks name
/// are taken over now. What could not be taken over, for the log.
pub fn register<R: Runtime>(
    app: &AppHandle<R>,
    game: &'static str,
    package: Package,
    hooks: impl Hooks,
) -> Result<Vec<String>, String> {
    let component = component(game, &package)?;
    let home = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("no local data folder: {e}"))?;
    let store = store_dir(&home, &component);
    let me = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.canonicalize().ok());
    let problems = take_over(&component, &store, &hooks.legacy(), me.as_deref());
    let entry = Entry {
        component,
        store,
        hooks: Box::new(hooks),
    };
    registry()
        .write()
        .map_err(|_| "the component registry is poisoned")?
        .insert((game.to_owned(), package.id.to_owned()), Arc::new(entry));
    Ok(problems)
}

fn entry(game: &str, id: &str) -> Result<Arc<Entry>, String> {
    registry()
        .read()
        .map_err(|_| "the component registry is poisoned".to_owned())?
        .get(&(game.to_owned(), id.to_owned()))
        .cloned()
        .ok_or_else(|| format!("{game} has no component \"{id}\" on this PC."))
}

/// The release in use of a registered component, intact: what a game runs.
pub fn active(game: &str, id: &str) -> Option<super::Active> {
    let entry = entry(game, id).ok()?;
    super::active(&entry.component, &entry.store)
}

/// A component as Settings and the window show it.
#[derive(Debug, Clone, Serialize)]
pub struct Info {
    pub game: String,
    pub id: String,
    pub name: String,
    pub details: Details,
    pub running: Option<Running>,
    /// Why nothing can run, when nothing can.
    pub error: Option<String>,
}

fn info_of(entry: &Entry) -> Info {
    let (running, error) = match entry.hooks.running() {
        Ok(running) => (running, None),
        Err(e) => (None, Some(e)),
    };
    let name = listed(entry.component.game, entry.component.id)
        .map(|(name, ..)| name.to_owned())
        .unwrap_or_else(|| entry.component.id.to_owned());
    Info {
        game: entry.component.game.to_owned(),
        id: entry.component.id.to_owned(),
        name,
        details: details(&entry.component, &entry.store),
        running,
        error,
    }
}

/// Every registered component, by game then component.
#[tauri::command]
pub fn components_installed() -> Result<Vec<Info>, String> {
    let registry = registry()
        .read()
        .map_err(|_| "the component registry is poisoned".to_owned())?;
    let mut all: Vec<Info> = registry.values().map(|entry| info_of(entry)).collect();
    all.sort_by(|a, b| (&a.game, &a.id).cmp(&(&b.game, &b.id)));
    Ok(all)
}

#[tauri::command]
pub fn component_info(game: String, component: String) -> Result<Info, String> {
    let entry = entry(&game, &component)?;
    Ok(info_of(&entry))
}

/// Look for a release newer than the one in use (any, while none is).
#[tauri::command]
pub async fn component_check(game: String, component: String) -> Result<super::Check, String> {
    let entry = entry(&game, &component)?;
    super::check(&entry.component, &entry.store).await
}

/// How far a download is, as the window hears it (`component-progress`).
#[derive(Debug, Clone, Serialize)]
struct Progress {
    game: String,
    component: String,
    downloaded: u64,
    total: Option<u64>,
}

/// Download release `tag` and check every byte of it; it is not used until
/// [`component_activate`].
#[tauri::command]
pub async fn component_download(
    app: AppHandle,
    game: String,
    component: String,
    tag: String,
) -> Result<(), String> {
    let entry = entry(&game, &component)?;
    // At most a few events a second, and always the last one.
    let last = std::sync::Mutex::new(Instant::now() - Duration::from_secs(1));
    let progress = move |downloaded: u64, total: Option<u64>| {
        let due = last.lock().is_ok_and(|mut last| {
            let due = last.elapsed() >= Duration::from_millis(150) || total == Some(downloaded);
            if due {
                *last = Instant::now();
            }
            due
        });
        if due {
            let _ = app.emit(
                "component-progress",
                Progress {
                    game: game.clone(),
                    component: component.clone(),
                    downloaded,
                    total,
                },
            );
        }
    };
    super::download(&entry.component, &tag, &entry.store, progress).await
}

/// Use the downloaded release `tag` from now on, when the game says it may
/// be replaced now.
#[tauri::command]
pub fn component_activate(
    app: AppHandle,
    game: String,
    component: String,
    tag: String,
) -> Result<(), String> {
    let entry = entry(&game, &component)?;
    entry.hooks.may_replace(&app)?;
    super::activate(&entry.component, &entry.store, &tag)
}

/// Go back to the release in use before the last switch, when the game says
/// it may be replaced now.
#[tauri::command]
pub fn component_revert(app: AppHandle, game: String, component: String) -> Result<(), String> {
    let entry = entry(&game, &component)?;
    entry.hooks.may_replace(&app)?;
    super::revert(&entry.component, &entry.store)
}

/// Show the component's folder in the launcher's folder.
#[tauri::command]
pub fn component_open_folder(
    app: AppHandle,
    game: String,
    component: String,
) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let entry = entry(&game, &component)?;
    std::fs::create_dir_all(&entry.store).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(entry.store.to_string_lossy(), None::<&str>)
        .map_err(|e| e.to_string())
}
