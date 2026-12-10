// Derives everything that has to know which games the launcher is built
// with from the one list, games/games.json (docs/GAME-MODULES.md):
//
//   node scripts/games.mjs           write the derived files
//   node scripts/games.mjs --check   fail if one is stale (CI, and before pushing)
//   node scripts/games.mjs --list    print the games' ids, one a line
//
// The derived files are committed, as the design tokens and the generated
// types are: the window's registry, the backend's game modules, the
// window's permission to call each game's plugin, and each game's server
// files in the installer.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as prettier from "prettier";
import {
  DERIVED,
  GAMES_FILE,
  GAME_FILE,
  capability,
  gameDir,
  gamesRs,
  gamesTestsRs,
  SERVER_COMPONENT,
  parseGame,
  parseGames,
  pinPath,
  registryTs,
  windowsConf,
} from "./lib/games.mjs";
import { parsePin } from "./lib/pin.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The listed games with their manifests; a listed game must have its folder. */
export function readGames(from = root) {
  return parseGames(readFileSync(join(from, GAMES_FILE), "utf8")).map(({ id, components }) => {
    const dir = gameDir(from, id);
    for (const needed of ["window/index.ts", "backend/mod.rs", GAME_FILE]) {
      if (!existsSync(join(dir, needed))) {
        throw new Error(`${GAMES_FILE} lists ${id}, but games/${id}/${needed} is missing.`);
      }
    }
    const game = parseGame(readFileSync(join(dir, GAME_FILE), "utf8"));
    // The list says where a game's server comes from; the game's folder
    // says what is bundled. They have to tell the same story.
    const source = components.find((component) => component.id === SERVER_COMPONENT);
    if (Boolean(source) !== Boolean(game.server)) {
      throw new Error(
        game.server
          ? `games/${id} bundles a server, but ${GAMES_FILE} lists no "${SERVER_COMPONENT}" component for it.`
          : `${GAMES_FILE} lists a "${SERVER_COMPONENT}" component for ${id}, but games/${id}/${GAME_FILE} bundles none.`,
      );
    }
    if (source) {
      const pin = parsePin(readFileSync(pinPath(from, id), "utf8"));
      if (pin.repository !== source.repository) {
        throw new Error(
          `games/${id} pins its server from ${pin.repository}, but ${GAMES_FILE} says it comes from ${source.repository}.`,
        );
      }
    }
    return {
      id,
      components,
      ...game,
      // Tests the game runs against the built launcher, if it has some.
      tests: existsSync(join(dir, "backend", "tests", "mod.rs")),
    };
  });
}

async function json(path, value) {
  const config = await prettier.resolveConfig(path);
  return prettier.format(JSON.stringify(value), { ...config, filepath: path });
}

async function ts(path, text) {
  const config = await prettier.resolveConfig(path);
  return prettier.format(text, { ...config, filepath: path });
}

/** Each derived file's text for `games`, by path from the repository root. */
export async function derive(games, from = root) {
  const ids = games.map((game) => game.id);
  const windows = JSON.parse(readFileSync(join(from, DERIVED.windows), "utf8"));
  return {
    [DERIVED.registry]: await ts(join(from, DERIVED.registry), registryTs(ids)),
    [DERIVED.backend]: gamesRs(ids),
    [DERIVED.tests]: gamesTestsRs(games.filter((game) => game.tests).map((game) => game.id)),
    [DERIVED.capability]: await json(join(from, DERIVED.capability), capability(games)),
    [DERIVED.windows]: await json(join(from, DERIVED.windows), windowsConf(windows, games)),
  };
}

/** The derived files that differ from what `games` gives. */
export async function stale(from = root) {
  const files = await derive(readGames(from), from);
  return Object.entries(files)
    .filter(([path, text]) => {
      const file = join(from, path);
      return !existsSync(file) || readFileSync(file, "utf8").replace(/\r\n/g, "\n") !== text;
    })
    .map(([path]) => path);
}

async function main() {
  const games = readGames();
  if (process.argv.includes("--list")) {
    for (const game of games) console.log(game.id);
    return;
  }
  if (process.argv.includes("--check")) {
    const differ = await stale();
    if (differ.length > 0) {
      throw new Error(
        `Not what ${GAMES_FILE} gives: ${differ.join(", ")}. Run \`pnpm games\` and commit the result.`,
      );
    }
    console.log(
      `${games.length} game(s): ${games.map((g) => g.id).join(", ") || "none"}. Derived files are current.`,
    );
    return;
  }
  for (const [path, text] of Object.entries(await derive(games))) {
    writeFileSync(join(root, path), text);
    console.log(`Wrote ${path}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
