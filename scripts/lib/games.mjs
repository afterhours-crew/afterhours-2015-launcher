// The games this launcher is built with (games/games.json), each game's
// build manifest (games/<id>/game.json), where a game's files are, and the
// files derived from the list (docs/GAME-MODULES.md). Pure helpers for
// scripts/games.mjs and the scripts that fetch, check and package servers;
// the Rust side reads the same files in src-tauri/src/pin.rs.
import { join } from "node:path";

export const GAMES_FILE = "games/games.json";
export const GAME_FILE = "game.json";

const GAME_ID = /^[a-z][a-z0-9]{0,31}$/;
const FILE_NAME = /^[A-Za-z0-9._-]{1,128}$/;

export function isGameId(text) {
  return typeof text === "string" && GAME_ID.test(text);
}

function plainName(name) {
  return typeof name === "string" && FILE_NAME.test(name) && name !== "." && name !== "..";
}

const REPOSITORY = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
/** A minisign public key as Tauri's updater takes one: base64, on one line. */
const PUBLIC_KEY = /^[A-Za-z0-9+/]{40,400}={0,2}$/;
const COMPONENT_KEYS = ["id", "name", "repository", "public_key"];

function parseComponent(game, component) {
  const where = `${GAMES_FILE}: ${game}`;
  if (typeof component !== "object" || component === null || Array.isArray(component)) {
    throw new Error(`${where}: each component must be an object.`);
  }
  const keys = Object.keys(component).sort().join();
  if (keys !== [...COMPONENT_KEYS].sort().join()) {
    throw new Error(
      `${where}: a component must have exactly the keys ${COMPONENT_KEYS.join(", ")}.`,
    );
  }
  const { id, name, repository, public_key } = component;
  if (!isGameId(id)) throw new Error(`${where}: ${JSON.stringify(id)} is not a component id.`);
  if (typeof name !== "string" || name.trim() === "" || name.length > 40) {
    throw new Error(`${where}: component ${id} needs a short name.`);
  }
  if (typeof repository !== "string" || !REPOSITORY.test(repository)) {
    throw new Error(`${where}: component ${id}'s repository must be owner/name.`);
  }
  if (public_key !== null && (typeof public_key !== "string" || !PUBLIC_KEY.test(public_key))) {
    throw new Error(
      `${where}: component ${id}'s public_key must be null or a base64 minisign public key.`,
    );
  }
  return { id, name, repository, public_key };
}

/**
 * The games in `games/games.json`, in order: each game's id and its
 * components, which are the parts of it that are published and updated on
 * their own (its server): where each comes from (`repository`, a GitHub
 * `owner/name`) and the key its updates must be signed with (`public_key`;
 * `null` while it only ever arrives with the launcher). Throws with the
 * reason.
 */
export function parseGames(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch (e) {
    throw new Error(`${GAMES_FILE} is not JSON: ${e.message}`);
  }
  const keys =
    typeof list === "object" && list !== null && !Array.isArray(list) ? Object.keys(list) : [];
  if (keys.join() !== "games" || !Array.isArray(list.games)) {
    throw new Error(`${GAMES_FILE} must hold one object with one key, games: a list of games.`);
  }
  const seen = new Set();
  return list.games.map((game) => {
    if (typeof game !== "object" || game === null || Array.isArray(game)) {
      throw new Error(`${GAMES_FILE}: each game must be an object with an id and its components.`);
    }
    const { id, components, ...rest } = game;
    if (!isGameId(id)) {
      throw new Error(
        `${GAMES_FILE}: ${JSON.stringify(id)} is not a game id (a lowercase letter, then lowercase letters and digits).`,
      );
    }
    if (seen.has(id)) throw new Error(`${GAMES_FILE} lists ${id} twice.`);
    seen.add(id);
    if (Object.keys(rest).length > 0) {
      throw new Error(`${GAMES_FILE}: ${id} has an unknown key, ${Object.keys(rest)[0]}.`);
    }
    if (!Array.isArray(components)) {
      throw new Error(`${GAMES_FILE}: ${id} needs components, a list (empty for none).`);
    }
    const parsed = components.map((component) => parseComponent(id, component));
    const ids = parsed.map((component) => component.id);
    if (new Set(ids).size !== ids.length) {
      throw new Error(`${GAMES_FILE}: ${id} lists a component twice.`);
    }
    return { id, components: parsed };
  });
}

/** The component of a game that is its bundled server. */
export const SERVER_COMPONENT = "server";

/** A game's build manifest: the server it bundles, or `null` for none. */
export function parseGame(text) {
  let game;
  try {
    game = JSON.parse(text);
  } catch (e) {
    throw new Error(`${GAME_FILE} is not JSON: ${e.message}`);
  }
  if (typeof game !== "object" || game === null || Array.isArray(game)) {
    throw new Error(`${GAME_FILE} must hold one object.`);
  }
  const extra = Object.keys(game).filter((key) => key !== "server");
  if (extra.length > 0) throw new Error(`${GAME_FILE}: unknown key ${extra[0]}.`);
  if (game.server === undefined || game.server === null) return { server: null };
  const { file, notices, ...rest } = game.server;
  if (Object.keys(rest).length > 0)
    throw new Error(`${GAME_FILE}: unknown key server.${Object.keys(rest)[0]}.`);
  if (!plainName(file) || !file.endsWith(".exe")) {
    throw new Error(`${GAME_FILE}: server.file must be a plain .exe file name.`);
  }
  if (!Array.isArray(notices) || !notices.every(plainName)) {
    throw new Error(`${GAME_FILE}: server.notices must be a list of plain file names.`);
  }
  return { server: { file, notices } };
}

export function gameDir(root, id) {
  return join(root, "games", id);
}

/** Where a game pins its server's release. */
export function pinPath(root, id) {
  return join(gameDir(root, id), "server-pin.json");
}

/** Where a game keeps its server's JSON schemas. */
export function schemasDir(root, id) {
  return join(gameDir(root, id), "schemas");
}

/** Where the types generated from those schemas go. */
export function typesDir(root, id) {
  return join(gameDir(root, id), "window", "api", "generated");
}

/**
 * A file of a game's server as it sits beside the launcher once installed,
 * and under `src-tauri/binaries` before bundling: forward slashes, relative.
 */
export function serverFile(id, name) {
  return `games/${id}/server/${name}`;
}

/** Where `pnpm sidecar` places a file of a game's server for bundling. */
export function placedPath(root, id, name) {
  return join(root, "src-tauri", "binaries", "games", id, "server", name);
}

const GENERATED = "Generated by `pnpm games` from games/games.json. Do not edit.";

/**
 * src/lib/games/registry.ts: the window's imports of each game's module.
 * Where each game's components come from it reads from games/games.json
 * itself, so that is said in one place only.
 */
export function registryTs(ids) {
  const imports = ids.map(
    (id) => `import { game as ${id} } from "../../../games/${id}/window/index";`,
  );
  return [
    `// ${GENERATED}`,
    "// The one place the window names its games (docs/GAME-MODULES.md).",
    "",
    'import type { ComponentSource, GameModule } from "./module";',
    'import index from "../../../games/games.json";',
    ...imports,
    "",
    `export const GAMES: readonly GameModule[] = [${ids.join(", ")}];`,
    "",
    "/** A game in games/games.json. */",
    "interface Listed {",
    "  id: string;",
    "  components: readonly {",
    "    id: string;",
    "    name: string;",
    "    repository: string;",
    "    public_key: string | null;",
    "  }[];",
    "}",
    "",
    "/**",
    " * Where each game's components come from, and the key their updates are",
    " * signed with: read from the list itself.",
    " */",
    "export const SOURCES: Readonly<Record<string, readonly ComponentSource[]>> = Object.fromEntries(",
    "  (index.games as readonly Listed[]).map((game) => [",
    "    game.id,",
    "    game.components.map(({ id, name, repository, public_key }) => ({",
    "      id,",
    "      name,",
    "      repository,",
    "      publicKey: public_key,",
    "    })),",
    "  ]),",
    ");",
    "",
  ].join("\n");
}

/** src-tauri/src/games.rs: the backend's game modules and their registration. */
export function gamesRs(ids) {
  const modules = ids.flatMap((id) => [
    `#[path = "../../games/${id}/backend/mod.rs"]`,
    `pub mod ${id};`,
    "",
  ]);
  const plugins =
    ids.length === 0
      ? [
          "pub fn plugins(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {",
          "    builder",
          "}",
        ]
      : [
          "pub fn plugins(mut builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {",
          ...ids.map((id) => `    builder = builder.plugin(${id}::plugin());`),
          "    builder",
          "}",
        ];
  const entry = [
    "pub fn entry() -> bool {",
    ...ids.flatMap((id) => [`    if ${id}::entry() {`, "        return true;", "    }"]),
    "    false",
    "}",
  ];
  return [
    `// ${GENERATED}`,
    "// The one place the backend names its games (docs/GAME-MODULES.md).",
    "",
    ...modules,
    "/// Add each game's backend plugin to the application.",
    ...plugins,
    "",
    "/// Whether this process was started as a game's helper and has run as one.",
    ...entry,
    "",
  ].join("\n");
}

/**
 * src-tauri/tests/games.rs: the tests each game runs against the built
 * launcher (its `backend/tests/mod.rs`), for the games that have some.
 */
export function gamesTestsRs(ids) {
  return [
    `// ${GENERATED}`,
    "// Each game's tests of the built launcher (docs/GAME-MODULES.md).",
    ...ids.flatMap((id) => [
      "",
      `#[path = "../../games/${id}/backend/tests/mod.rs"]`,
      `mod ${id};`,
    ]),
    "",
  ].join("\n");
}

/**
 * src-tauri/capabilities/games.json: the window may call each game's plugin,
 * and open the release pages of each game's components.
 */
export function capability(games) {
  const pages = [
    ...new Set(games.flatMap((game) => game.components.map((component) => component.repository))),
  ].map((repository) => ({ url: `https://github.com/${repository}/*` }));
  return {
    $schema: "https://schema.tauri.app/config/2/capability",
    identifier: "games",
    description: `${GENERATED.slice(0, -1)}: the main window may call each game's backend plugin and open its components' release pages.`,
    windows: ["main"],
    permissions: [
      ...games.map((game) => `${game.id}:default`),
      ...(pages.length > 0 ? [{ identifier: "opener:allow-open-url", allow: pages }] : []),
    ],
  };
}

/**
 * src-tauri/tauri.windows.conf.json with each game's server files as
 * resources: from where `pnpm sidecar` places them to the game's folder
 * beside the launcher. The rest of the file is kept.
 */
export function windowsConf(current, games) {
  const resources = {};
  for (const { id, server } of games) {
    if (!server) continue;
    for (const name of [server.file, ...server.notices]) {
      resources[`binaries/${serverFile(id, name)}`] = serverFile(id, name);
    }
  }
  const { externalBin: _beside, resources: _old, ...bundle } = current.bundle ?? {};
  return { ...current, bundle: { ...bundle, resources } };
}

/** The derived files, by path from the repository root, for `games`. */
export const DERIVED = {
  registry: "src/lib/games/registry.ts",
  backend: "src-tauri/src/games.rs",
  tests: "src-tauri/tests/games.rs",
  capability: "src-tauri/capabilities/games.json",
  windows: "src-tauri/tauri.windows.conf.json",
};
