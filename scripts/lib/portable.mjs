// The no-install ZIP: what it contains and where each file comes from.
// Pure, so the layout is tested; scripts/portable-zip.mjs copies and zips.
//
// The files sit as the installer places them: the launcher at the top and
// each game's server in the game's own folder (games/<id>/server), so the
// launcher finds its games' servers and, unzipped into a game folder, finds
// that game there too. `portable.txt` marks the copy as not installed
// (src-tauri/src/info.rs): it then offers each update's download page
// instead of installing it.
import { join } from "node:path";
import { placedPath, serverFile } from "./games.mjs";

/** The launcher's name inside the ZIP. */
export const LAUNCHER_NAME = "Afterhours2015Launcher.exe";
/** Tells the launcher it was not installed; must match info.rs. */
export const MARKER_NAME = "portable.txt";

const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(-[0-9A-Za-z.-]{1,64})?$/;

/** The ZIP's file name, beside the installer's `Afterhours_<version>_x64-setup.exe`. */
export function zipName(version) {
  if (!VERSION.test(version)) throw new Error(`${version} is not a launcher version.`);
  return `Afterhours_${version}_x64-portable.zip`;
}

/**
 * A game's server files in the ZIP: the program, checked against `sha256`,
 * and its notices, each from `from(name)`.
 */
export function serverLayout({ id, server, sha256, from }) {
  return [
    { from: from(server.file), to: serverFile(id, server.file), sha256 },
    ...server.notices.map((name) => ({ from: from(name), to: serverFile(id, name) })),
  ];
}

/**
 * Every file in the ZIP: `to` inside the ZIP, `from` in the checkout.
 * `exe` is the release build of the launcher; `games` are the listed games
 * that bundle a server, each with its `pin`.
 */
export function portableLayout({ root, exe, games }) {
  return [
    { from: exe, to: LAUNCHER_NAME },
    { from: join(root, "packaging", MARKER_NAME), to: MARKER_NAME },
    { from: join(root, "LICENSE"), to: "LICENSE" },
    ...games.flatMap((game) =>
      serverLayout({
        id: game.id,
        server: game.server,
        sha256: game.pin.executable_sha256,
        from: (name) => placedPath(root, game.id, name),
      }),
    ),
  ];
}
