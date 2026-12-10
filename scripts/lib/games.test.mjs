import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { derive, readGames, stale } from "../games.mjs";
import {
  DERIVED,
  GAMES_FILE,
  capability,
  gamesRs,
  gamesTestsRs,
  parseGame,
  parseGames,
  placedPath,
  registryTs,
  serverFile,
  windowsConf,
} from "./games.mjs";

const root = resolve(import.meta.dirname, "..", "..");
const slashes = (path) => path.replaceAll("\\", "/");

describe("the list of games", () => {
  it("names each game once, by a plain id", () => {
    expect(parseGames('{"games": ["racer", "kart2"]}')).toEqual(["racer", "kart2"]);
    expect(parseGames('{"games": []}')).toEqual([]);
    for (const bad of [
      '{"games": ["racer", "racer"]}',
      '{"games": ["Racer"]}',
      '{"games": ["2kart"]}',
      '{"games": ["../racer"]}',
      '{"games": [""]}',
      '{"games": ["racer"], "extra": 1}',
      '["racer"]',
      "{",
    ]) {
      expect(() => parseGames(bad), bad).toThrow();
    }
  });

  it("reads what a game says of its server, or that it has none", () => {
    expect(parseGame('{"server": {"file": "RacerServer.exe", "notices": ["LICENSE"]}}')).toEqual({
      server: { file: "RacerServer.exe", notices: ["LICENSE"] },
    });
    expect(parseGame("{}")).toEqual({ server: null });
    for (const bad of [
      '{"server": {"file": "../RacerServer.exe", "notices": []}}',
      '{"server": {"file": "RacerServer", "notices": []}}',
      '{"server": {"file": "RacerServer.exe", "notices": ["a/b"]}}',
      '{"server": {"file": "RacerServer.exe"}}',
      '{"server": {"file": "RacerServer.exe", "notices": [], "extra": 1}}',
      '{"other": 1}',
      "[]",
    ]) {
      expect(() => parseGame(bad), bad).toThrow();
    }
  });

  it("keeps a game's server in the game's own folder, placed and installed", () => {
    expect(serverFile("racer", "RacerServer.exe")).toBe("games/racer/server/RacerServer.exe");
    expect(slashes(placedPath("/r", "racer", "LICENSE"))).toBe(
      "/r/src-tauri/binaries/games/racer/server/LICENSE",
    );
  });
});

describe("what is derived from the list", () => {
  const racer = { id: "racer", server: { file: "RacerServer.exe", notices: ["LICENSE"] } };
  const kart = { id: "kart", server: null };

  it("imports each game's module into the window's registry, in order", () => {
    const text = registryTs(["racer", "kart"]);
    expect(text).toContain('import { game as racer } from "../../../games/racer/window/index";');
    expect(text).toContain('import { game as kart } from "../../../games/kart/window/index";');
    expect(text).toContain("export const GAMES: readonly GameModule[] = [racer, kart];");
    expect(registryTs([])).toContain("export const GAMES: readonly GameModule[] = [];");
    expect(registryTs([])).not.toContain("game as");
  });

  it("declares each game's backend and adds its plugin", () => {
    const text = gamesRs(["racer", "kart"]);
    expect(text).toContain('#[path = "../../games/racer/backend/mod.rs"]\npub mod racer;');
    expect(text).toContain("    builder = builder.plugin(racer::plugin());");
    expect(text).toContain("    builder = builder.plugin(kart::plugin());");
    expect(text).toContain("    if kart::entry() {\n        return true;\n    }");
    // No games: nothing to declare, and nothing left unused.
    const none = gamesRs([]);
    expect(none).not.toContain("pub mod");
    expect(none).toContain(
      "pub fn plugins(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {\n    builder\n}",
    );
    expect(none).toContain("pub fn entry() -> bool {\n    false\n}");
  });

  it("runs the tests of the games that have some against the built launcher", () => {
    expect(gamesTestsRs(["racer"])).toContain(
      '#[path = "../../games/racer/backend/tests/mod.rs"]\nmod racer;',
    );
    expect(gamesTestsRs([])).not.toContain("mod ");
  });

  it("lets the window call each game's plugin and no other", () => {
    expect(capability(["racer", "kart"]).permissions).toEqual(["racer:default", "kart:default"]);
    expect(capability([]).permissions).toEqual([]);
    expect(capability(["racer"]).windows).toEqual(["main"]);
  });

  it("ships each game's server files from where they are placed to the game's folder", () => {
    const current = {
      mainBinaryName: "Launcher",
      bundle: { targets: ["nsis"], externalBin: ["binaries/Old"], resources: { old: "old" } },
    };
    expect(windowsConf(current, [racer, kart])).toEqual({
      mainBinaryName: "Launcher",
      bundle: {
        targets: ["nsis"],
        resources: {
          "binaries/games/racer/server/RacerServer.exe": "games/racer/server/RacerServer.exe",
          "binaries/games/racer/server/LICENSE": "games/racer/server/LICENSE",
        },
      },
    });
    expect(windowsConf(current, []).bundle.resources).toEqual({});
  });
});

describe("this checkout", () => {
  it("lists games that have their folders, and its derived files are current", async () => {
    const games = readGames(root);
    expect(games.map((game) => game.id)).toEqual(
      parseGames(readFileSync(join(root, GAMES_FILE), "utf8")),
    );
    // Stale after an edit of games/games.json: run `pnpm games`.
    expect(await stale(root)).toEqual([]);
  });

  it("takes a game out with one edit of the list", async () => {
    // A copy of the list's surroundings with no games: every derived file
    // then names none, and nothing else has to change.
    const copy = mkdtempSync(join(tmpdir(), "afterhours-games-"));
    try {
      for (const path of [DERIVED.windows, ".prettierrc"]) {
        cpSync(join(root, path), join(copy, path), { recursive: true });
      }
      cpSync(join(root, "games"), join(copy, "games"), {
        recursive: true,
        filter: (from) => !/[\\/](window|backend|schemas|contract)[\\/]/.test(from),
      });
      writeFileSync(join(copy, GAMES_FILE), '{ "games": [] }\n');
      expect(readGames(copy)).toEqual([]);
      const files = await derive([], copy);
      for (const text of Object.values(files)) {
        for (const game of readGames(root)) expect(text).not.toContain(game.id);
      }
      expect(JSON.parse(files[DERIVED.windows]).bundle.resources).toEqual({});
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });

  it("refuses a listed game whose folder is missing", () => {
    const copy = mkdtempSync(join(tmpdir(), "afterhours-games-"));
    try {
      cpSync(join(root, GAMES_FILE), join(copy, GAMES_FILE));
      writeFileSync(join(copy, GAMES_FILE), '{ "games": ["ghost"] }\n');
      expect(() => readGames(copy)).toThrow(/games\/ghost\/.* is missing/);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });
});
