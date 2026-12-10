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
fails when a derived file is stale.

| Derived file                        | What it holds                                         |
| ----------------------------------- | ----------------------------------------------------- |
| `src/lib/games/registry.ts`         | The window's imports of each game's module            |
| `src-tauri/src/games.rs`            | The backend's game modules and their registration     |
| `src-tauri/capabilities/games.json` | Permission for the window to call each game's backend |
| `src-tauri/tauri.windows.conf.json` | Each game's server files in the installer             |

To take a game out: remove its id from `games/games.json` and run
`pnpm games`. Its folder can stay or go; nothing else refers to it.

## A game's folder

```
games/<id>/
  server-pin.json     the server release this game bundles
  schemas/            that server's JSON schemas
  window/             the game's screens and logic (Svelte, TypeScript)
    index.ts          exports `game`, a GameModule
  backend/            the game's backend (Rust)
    mod.rs            exports `plugin()`, a Tauri plugin named <id>
    commands.txt      the plugin's commands, one per line
```

Installed, a game's files sit in the same shape beside the launcher:

```
<launcher folder>/
  Afterhours2015Launcher.exe
  games/<id>/server/      the game's server program and its notices
```

## What the shell provides, and what a game may use

The shell is `src/`: the console kit (`src/lib/console`), the home row, the
hub and game page frames, the router, the launcher's own settings and its
updater. A game imports the kit and the shell's services through `$lib/…`,
and its own files by relative path.

The rule runs one way: **a game may import the shell; the shell never
imports a game**, except through `src/lib/games/registry.ts`. One game never
imports another. `src/lib/games/boundary.test.ts` checks both.

## The window: GameModule

`src/lib/games/module.ts` defines what a game gives the shell:

- who it is: id, name, letters for its tile, place, blurb, colour, art, cover;
- whether it is added and whether its game folder is still there;
- its sections (the game page's side menu), each with its screen;
- its hub, its three numbers on the home, its setup screen;
- Play: a label, whether it can run now, and what running it does;
- what it has to say (its notifications and prompts);
- what the launcher's updater must know (the bundled server's version, whether
  an update may install now, and the copy of the saves made first).

Addresses name the game: `#/games/nfs16/profile/cars`. Older addresses
without a game (`#/profile/cars`) open the first game that has that section.

## The backend: one plugin per game

Each game's backend is a Tauri plugin named after its id, so its commands
are `plugin:<id>|<command>` and cannot collide with another game's. The
plugin keeps its own state, handles the window's close request for its own
server, and owns its slice of the settings.

`settings.json` keeps the launcher's own settings at the top and each
game's under `games.<id>`. A settings file from before game modules is read
as Need for Speed's and rewritten in the new shape on the next save.

## Servers

Each game pins its own server release in `games/<id>/server-pin.json`
(moved only by `scripts/server-pin.mjs bump --game <id>`) and carries that
server's schemas. The contract check, the generated types, the installer
and the release notes all run per game, over the list in `games.json`.
