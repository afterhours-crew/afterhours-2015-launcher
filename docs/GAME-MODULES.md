# Game modules

The launcher is a shell plus one module per game. A game owns everything
about itself: its screens, its hub, its settings, its backend code and its
server. The shell knows no game by name.

## The one entry point

`games/games.json` lists the games this launcher is built with:

```json
{ "games": ["nfs16"] }
```

Everything else that has to know the list is derived from it by
`pnpm games` and committed, as the design tokens and the generated types
are. `pnpm games --check` (part of the checks before pushing, and of CI)
fails when a derived file is stale; so does a test.

| Derived file                        | What it holds                                         |
| ----------------------------------- | ----------------------------------------------------- |
| `src/lib/games/registry.ts`         | The window's imports of each game's module            |
| `src-tauri/src/games.rs`            | The backend's game modules and their registration     |
| `src-tauri/tests/games.rs`          | The tests each game runs against the built launcher   |
| `src-tauri/capabilities/games.json` | Permission for the window to call each game's backend |
| `src-tauri/tauri.windows.conf.json` | Each game's server files in the installer             |

To take a game out: remove its id from `games/games.json` and run
`pnpm games`. Its folder can stay or go; nothing else refers to it.

To add one: make its folder (below), add its id to the list, run
`pnpm games`.

## A game's folder

```
games/<id>/
  game.json           what the build has to know: the server's file name
                      beside the launcher and the notices that ship with it
  server-pin.json     the server release this game bundles
  schemas/            that server's JSON schemas
  contract/           the check that the pinned server prints what the
                      schemas say (`pnpm contract` runs each game's)
  window/             the game's screens and logic (Svelte, TypeScript)
    index.ts          exports `game`, a GameModule
  backend/            the game's backend (Rust)
    mod.rs            exports `ID`, `plugin()` and `entry()`
    tests/mod.rs      its tests of the built launcher, if it has some
```

A game without a server of its own leaves `server` out of `game.json` and
has no pin, schemas or contract check.

Installed, and in the no-install ZIP, a game's files sit in the same shape
beside the launcher:

```
<launcher folder>/
  Afterhours2015Launcher.exe
  games/<id>/server/      the game's server program and its notices
```

What a game keeps in the launcher's config folder (not its saves: those are
its server's) is under `games/<id>/` there too.

## What the shell provides, and what a game may use

The shell is `src/` and `src-tauri/src/`: the console kit
(`src/lib/console`), the home row, the game page frame, the router, the
launcher's own settings and its updater. A game imports the kit and the
shell's services through `$lib/…`, and its own files by relative path.

The rule runs one way: **a game may import the shell; the shell never
imports a game**, except through the generated registries. One game never
imports another, and the shell's files name no game.
`src/lib/games/boundary.test.ts` checks all three.

## The window: GameModule

`src/lib/games/module.ts` defines what a game gives the shell:

- who it is: id, name, letters for its tile, place, blurb, colour, art, cover;
- whether it is added and whether its game folder is still there;
- its sections (the game page's side menu), each with its screen and, where
  it has some, its pages;
- its hub, its numbers on the home, its setup screen;
- Play: a label, whether it can run now, and what running it does;
- what it has to say (its notifications and prompts), and its rows on the
  launcher's Settings;
- what the launcher's updater must know (the bundled server's version,
  whether an update may install now, and the copy of the saves made first).

Addresses name the game: `#/games/nfs16/profile/cars`. Older addresses
without a game (`#/profile/cars`) open the first game that has that section.

## The backend: one plugin per game

Each game's backend is a Tauri plugin named after its id, so the window
calls `plugin:<id>|<command>`. The plugin keeps its own state, handles the
window's close request for its own server, and owns its slice of the
settings. The build gives the plugin permission for exactly the commands in
its `tauri::generate_handler![…]` list, and hands it the release it pins as
`GAME_<ID>_SERVER_REPOSITORY`, `_TAG`, `_SHA256` and `_FILE`.

Command names share one name space across the launcher's crate, so a
command of the launcher's core and one of a game cannot have the same Rust
function name; the core's own say whose they are (`launcher_settings`).

`settings.json` keeps the launcher's own settings at the top and each
game's under `games.<id>`. A settings file from before game modules is read
as Need for Speed's and rewritten in the new shape the next time that game
saves; nothing is lost in between.

## Servers

Each game pins its own server release in `games/<id>/server-pin.json`
(moved only by `scripts/server-pin.mjs bump`, with `--game <id>` once there
are several) and carries that server's schemas. Fetching, the contract
check, the generated types, the installer, the no-install ZIP and the
update manifest all run per game, over the list in `games.json`. The update
manifest names each game's server under `games.<id>.server`; the launcher
refuses an update that does not name a server it bundles, or names an older
one, and copies the saves of each game whose server changes.

One thing still follows a single server: the release notes and the pin-bump
automation (`scripts/release`, `pin-bump.yml`) name the server of the first
listed game that bundles one. A second game with its own server needs its
releases named in the notes as well; that wording is best settled when that
server exists.
