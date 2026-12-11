// Prepare an explicitly identified local NSIS preview input: the launcher
// with a candidate build of one game's server (`--game <id>`; the only game
// with a server when there is one). Never changes the production pin or
// publishes a release. Build/bundle with the printed config.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { readGames } from "./games.mjs";
import { pinPath } from "./lib/games.mjs";
import { parsePin, sha256 } from "./lib/pin.mjs";
import { previewBundleConfig, validatePreviewServer } from "./lib/preview-package.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const option = (name) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
try {
  const source = option("--server-package");
  const destination = option("--out");
  if (!source || !destination) {
    throw new Error("Use --server-package <canonical package folder> --out <new folder>.");
  }
  const servers = readGames(root).filter(
    (g) => g.server && (!option("--game") || g.id === option("--game")),
  );
  if (servers.length !== 1) {
    throw new Error("Name the game whose server this previews: --game <id>.");
  }
  const game = servers[0];
  const pin = parsePin(readFileSync(pinPath(root, game.id), "utf8"));
  const server = resolve(source);
  const out = resolve(destination);
  const info = JSON.parse(
    readFileSync(join(server, "build-info.json"), "utf8").replace(/^\uFEFF/, ""),
  );
  const bytes = readFileSync(join(server, pin.executable));
  validatePreviewServer(info, bytes, pin.repository);
  const contract = spawnSync(process.execPath, ["scripts/contract.mjs", "--game", game.id], {
    cwd: root,
    env: { ...process.env, AFTERHOURS_EXE: join(server, pin.executable) },
    stdio: "inherit",
  });
  if (contract.status !== 0) throw new Error("Preview server failed the GUI contract.");
  mkdirSync(out); // Existing evidence is never overwritten.
  const input = join(out, "input");
  mkdirSync(input);
  // Under the names the game gives its server files beside the launcher.
  writeFileSync(join(input, game.server.file), bytes);
  for (const name of game.server.notices) {
    copyFileSync(join(server, name), join(input, name));
  }
  const distribution = JSON.parse(
    readFileSync(join(root, "packaging/prologue-preview.json"), "utf8"),
  );
  const files = previewBundleConfig(input.replaceAll("\\", "/"), game.id, game.server);
  const config = { ...distribution, bundle: { ...distribution.bundle, ...files.bundle } };
  writeFileSync(join(out, "tauri-preview.json"), `${JSON.stringify(config, null, 2)}\n`);
  writeFileSync(
    join(out, "preview-input.json"),
    `${JSON.stringify({ game: game.id, server: info, executable_sha256: sha256(bytes), production_pin_changed: false }, null, 2)}\n`,
  );
  console.log(join(out, "tauri-preview.json"));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
