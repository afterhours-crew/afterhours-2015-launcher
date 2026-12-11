// Runs each listed game's contract check: the game's own script,
// games/<id>/contract/contract.mjs, which runs that game's pinned server
// and validates what it prints against the game's schemas. Arguments are
// passed on to each (`--schemas <dir>`); `--game <id>` runs one game's.
//
//   node scripts/contract.mjs [--game <id>] [arguments for the game's check]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readGames } from "./games.mjs";
import { gameDir } from "./lib/games.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const at = args.indexOf("--game");
const only = at >= 0 ? args[at + 1] : undefined;
if (at >= 0) args.splice(at, 2);

try {
  const games = readGames(root).filter((game) => !only || game.id === only);
  if (only && games.length === 0) throw new Error(`${only} is not a listed game.`);
  let ran = 0;
  for (const game of games) {
    const script = join(gameDir(root, game.id), "contract", "contract.mjs");
    if (!existsSync(script)) {
      // A game that bundles a server answers for what that server prints.
      if (game.server)
        throw new Error(`games/${game.id} bundles a server but has no contract check.`);
      continue;
    }
    console.log(`\n== ${game.id} ==`);
    const result = spawnSync(process.execPath, [script, ...args], { cwd: root, stdio: "inherit" });
    if (result.status !== 0) process.exit(result.status ?? 1);
    ran += 1;
  }
  console.log(`\nContract checks passed for ${ran} game(s).`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
