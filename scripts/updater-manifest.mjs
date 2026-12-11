// Checks a release's latest.json and adds each game's bundled server to it.
//
//   node scripts/updater-manifest.mjs <latest.json>
//
// The release workflow downloads tauri-action's latest.json from the draft
// release, runs this, and uploads the result in its place. The launcher
// refuses an update whose manifest does not name a game's server, or names
// an older one (src/lib/state/updates.ts).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readGames } from "./games.mjs";
import { pinPath } from "./lib/games.mjs";
import { parsePin } from "./lib/pin.mjs";
import { annotateManifest } from "./lib/release.mjs";

// The release workflow names the repository it runs in; by hand, this one.
const REPOSITORY = process.env.GITHUB_REPOSITORY || "afterhours-crew/afterhours-launcher";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const file = process.argv[2];
if (!file) {
  console.error("usage: updater-manifest.mjs <latest.json>");
  process.exit(2);
}
try {
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const games = readGames(root)
    .filter((game) => game.server)
    .map((game) => ({ id: game.id, pin: parsePin(readFileSync(pinPath(root, game.id), "utf8")) }));
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const annotated = annotateManifest(manifest, { version, repository: REPOSITORY, games });
  writeFileSync(file, JSON.stringify(annotated, null, 2) + "\n");
  console.log(
    `latest.json for ${version} names ${games.map((g) => `${g.id} server ${g.pin.tag}`).join(", ") || "no servers"}.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
