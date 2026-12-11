import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readGames } from "../games.mjs";
import { pinPath } from "./games.mjs";
import { parsePin } from "./pin.mjs";
import { LAUNCHER_NAME, MARKER_NAME, portableLayout, zipName } from "./portable.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const games = readGames(root)
  .filter((game) => game.server)
  .map((game) => ({ ...game, pin: parsePin(readFileSync(pinPath(root, game.id), "utf8")) }));
const slashes = (path) => path.replaceAll("\\", "/");

describe("the no-install ZIP", () => {
  it("is named after the launcher version, beside the installer", () => {
    expect(zipName("0.1.0")).toBe("Afterhours_0.1.0_x64-portable.zip");
    for (const bad of ["v0.1.0", "0.1", "../0.1.0", ""]) expect(() => zipName(bad)).toThrow();
  });

  it("holds the launcher, the marker and the licence: no game's server", () => {
    const layout = portableLayout({ root, exe: "built.exe" });
    expect(layout.map((f) => f.to)).toEqual([LAUNCHER_NAME, MARKER_NAME, "LICENSE"]);
    expect(layout[0].from).toBe("built.exe");
  });

  it("uses the marker the app looks for, which tells the user what it is", () => {
    const info = readFileSync(join(root, "src-tauri", "src", "info.rs"), "utf8");
    expect(info).toContain(`PORTABLE_MARKER: &str = "${MARKER_NAME}"`);
    const marker = readFileSync(join(root, "packaging", MARKER_NAME), "utf8");
    expect(marker).toContain(LAUNCHER_NAME);
    expect(marker).toContain("without installing");
  });

  it("ships no server, as the installer ships none", () => {
    const windows = JSON.parse(readFileSync(join(root, "src-tauri/tauri.windows.conf.json")));
    expect(`${windows.mainBinaryName}.exe`).toBe(LAUNCHER_NAME);
    expect(windows.bundle.externalBin).toBeUndefined();
    expect(windows.bundle.resources ?? {}).toEqual({});
    // The upstream download remains unchanged; only its distribution name changes.
    expect(games[0].pin.executable).toBe("Afterhours.exe");
  });
});
