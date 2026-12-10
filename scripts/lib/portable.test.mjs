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

  it("holds the launcher, the marker, the licence and each game's pinned server in its folder", () => {
    const layout = portableLayout({ root, exe: "built.exe", games });
    expect(layout.map((f) => f.to)).toEqual([
      LAUNCHER_NAME,
      MARKER_NAME,
      "LICENSE",
      "games/nfs16/server/Afterhours2015Server.exe",
      "games/nfs16/server/LICENSE",
      "games/nfs16/server/THIRD-PARTY-NOTICES.txt",
      "games/nfs16/server/build-info.json",
    ]);
    expect(layout[0].from).toBe("built.exe");
    // The server is the verified copy `pnpm sidecar` placed, checked against the pin.
    expect(slashes(layout[3].from)).toMatch(
      /src-tauri\/binaries\/games\/nfs16\/server\/Afterhours2015Server\.exe$/,
    );
    expect(layout[3].sha256).toBe(games[0].pin.executable_sha256);
  });

  it("gives each game its own folder, and a launcher without servers none", () => {
    const pin = { executable_sha256: "a".repeat(64) };
    const two = portableLayout({
      root: "/r",
      exe: "built.exe",
      games: [
        { id: "racer", server: { file: "RacerServer.exe", notices: ["LICENSE"] }, pin },
        { id: "kart", server: { file: "KartServer.exe", notices: [] }, pin },
      ],
    });
    expect(two.slice(3).map((f) => f.to)).toEqual([
      "games/racer/server/RacerServer.exe",
      "games/racer/server/LICENSE",
      "games/kart/server/KartServer.exe",
    ]);
    expect(portableLayout({ root: "/r", exe: "built.exe", games: [] }).map((f) => f.to)).toEqual([
      LAUNCHER_NAME,
      MARKER_NAME,
      "LICENSE",
    ]);
  });

  it("uses the marker the app looks for, which tells the user what it is", () => {
    const info = readFileSync(join(root, "src-tauri", "src", "info.rs"), "utf8");
    expect(info).toContain(`PORTABLE_MARKER: &str = "${MARKER_NAME}"`);
    const marker = readFileSync(join(root, "packaging", MARKER_NAME), "utf8");
    expect(marker).toContain(LAUNCHER_NAME);
    expect(marker).toContain("without installing");
  });

  it("puts the same files in the same places as the installer", () => {
    const windows = JSON.parse(readFileSync(join(root, "src-tauri/tauri.windows.conf.json")));
    expect(`${windows.mainBinaryName}.exe`).toBe(LAUNCHER_NAME);
    expect(windows.bundle.externalBin).toBeUndefined();
    const zip = portableLayout({ root, exe: "built.exe", games })
      .map((f) => f.to)
      .filter((to) => to.startsWith("games/"));
    expect(Object.values(windows.bundle.resources)).toEqual(zip);
    // The upstream download remains unchanged; only its distribution name changes.
    expect(games[0].pin.executable).toBe("Afterhours.exe");
  });
});
