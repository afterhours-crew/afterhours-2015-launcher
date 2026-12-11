# Contributing

The launcher is a Tauri 2 desktop app: Rust in `src-tauri/`, Svelte 5 with
Vite and TypeScript in `src/`. It runs sessions through `Afterhours2015Server.exe`,
published by the [afterhours-2015](https://github.com/afterhours-crew/afterhours-2015)
repository and downloaded by a game's setup (its types follow the release
pinned in `games/nfs16/server-pin.json`), and never touches the game or server
itself.

## Setup

Install Rust (the version in `rust-toolchain.toml`), Node 24 and pnpm, plus
the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your
platform. Then:

```sh
pnpm install --frozen-lockfile
pnpm sidecar
pnpm tauri dev
```

`AFTERHOURS_EXE=<path>` makes a development build run another server build.
It must be an `Afterhours` bundle (`cargo build -p nfs-afterhours-bundle` in
afterhours-2015), not a standalone `nfs-afterhours`, which fails the first
run's file check because it looks for `nfs-server` next to itself.

## Checks

```sh
pnpm format:check
pnpm versions
pnpm check
pnpm test
pnpm contract
cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
```

CI runs the same on Linux and Windows, compiles the app and builds the
unsigned Windows installer.

## Where things go

| Path                                    | Owns                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| `games/games.json`                      | the games the launcher is built with; `pnpm games` derives the registries from it           |
| `games/<id>/window/`                    | a game's screens, hub, setup, state and sample records; `index.ts` exports its `GameModule` |
| `games/<id>/backend/`                   | a game's Rust plugin: its commands, state and settings slice                                |
| `games/nfs16/server-pin.json`           | the one server release that game bundles                                                    |
| `games/nfs16/schemas/`                  | JSON Schemas of that server's output; `pnpm types` generates from them                      |
| `games/nfs16/backend/server.rs`         | which server executable runs (bundled, or `AFTERHOURS_EXE` in dev)                          |
| `games/nfs16/backend/cli.rs`            | running it within deadlines, event streaming                                                |
| `games/nfs16/backend/data.rs`           | reading the data folder's session records, copying saves aside                              |
| `games/nfs16/backend/updates.rs`        | what the launcher's updater asks of the game                                                |
| `games/nfs16/backend/detect.rs`         | guessing the game directory                                                                 |
| `src-tauri/src/pin.rs`                  | reading pins, the games list and hashing; also compiled into `build.rs`                     |
| `src-tauri/src/settings.rs`             | the settings file: the launcher's own settings and a slice per game                         |
| `src/lib/console/`                      | the console kit: components, tokens and the keyboard and controller engine                  |
| `src/lib/games/`                        | what a game gives the launcher (`module.ts`) and the generated registry                     |
| `src/lib/state/`                        | the launcher's routes, update rules and stores, as pure functions where possible            |
| `src/lib/components/`, `src/lib/views/` | the shell's own components and screens (home, Add a game, Settings)                         |
| `design/`                               | tokens and the design rules                                                                 |
| `scripts/`                              | games, pin, types, contract, version, release-manifest and release tooling                  |

## Licenses

MPL-2.0 for this repository. Dependencies: Tauri and its plugins (dialog,
opener, process, updater, window-state; MIT or Apache-2.0), `sha2` (MIT or Apache-2.0),
Svelte and Vite (MIT), `@tabler/icons-svelte` (MIT), the DM Sans font through
fontsource (SIL OFL 1.1), and for tooling only `json-schema-to-typescript`,
`ajv` and `fflate` (MIT). The server a game's setup downloads is MPL-2.0 and
comes with its own `LICENSE` and `THIRD-PARTY-NOTICES.txt`. Review a new dependency's
license before adding it.

Discord presence uses `discord-presence` 3.2.0 and Tokio 1.53.3 (MIT).
The added dependency graph includes `tokio-macros`, `cfg_aliases`, `nix`, and
`quork-proc` (MIT), plus `num-derive`, `paste`, `proc-macro-error2`,
`proc-macro-error-attr2`, `quork`, and `windows-sys` (MIT or Apache-2.0).
Their versions are recorded in `Cargo.lock`; no Discord SDK binary is bundled.
