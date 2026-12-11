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
  isWebUrl,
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
  const server = {
    id: "server",
    name: "Server",
    releases: "https://example.org/racer/releases/latest",
    public_key: null,
  };
  // Every game says its Discord application; none, unless a case says one.
  const list = (...games) =>
    JSON.stringify({
      games: games.map((game) =>
        typeof game === "object" && game !== null && !("discord" in game)
          ? { discord: null, ...game }
          : game,
      ),
    });

  it("names each game once, by a plain id, with its components", () => {
    expect(
      parseGames(list({ id: "racer", components: [server] }, { id: "kart2", components: [] })),
    ).toEqual([
      { id: "racer", discord: null, components: [server] },
      { id: "kart2", discord: null, components: [] },
    ]);
    expect(
      parseGames(list({ id: "racer", discord: "1565749588378259597", components: [] }))[0].discord,
    ).toBe("1565749588378259597");
    // A list from before the field (an older release's) has no presence.
    expect(parseGames(JSON.stringify({ games: [{ id: "racer", components: [] }] }))).toEqual([
      { id: "racer", discord: null, components: [] },
    ]);
    expect(parseGames('{"games": []}')).toEqual([]);
    for (const bad of [
      list({ id: "racer", components: [] }, { id: "racer", components: [] }),
      list({ id: "Racer", components: [] }),
      list({ id: "2kart", components: [] }),
      list({ id: "../racer", components: [] }),
      list({ id: "", components: [] }),
      list({ id: "racer" }),
      list({ id: "racer", components: [], extra: 1 }),
      list({ id: "racer", discord: "racer", components: [] }),
      list({ id: "racer", discord: "12345", components: [] }),
      list({ id: "racer", discord: 1565749588378259, components: [] }),
      list("racer"),
      '{"games": [], "extra": 1}',
      '["racer"]',
      "{",
    ]) {
      expect(() => parseGames(bad), bad).toThrow();
    }
  });

  it("says where each component comes from and whose signature its updates carry", () => {
    const key = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDdDMzE3MjJFMEFCNTI3OTMK";
    const signed = { ...server, public_key: key };
    expect(parseGames(list({ id: "racer", components: [signed] }))[0].components[0]).toEqual(
      signed,
    );
    const component = (patch) => list({ id: "racer", components: [{ ...server, ...patch }] });
    for (const bad of [
      component({ releases: "someone/racer-server" }),
      component({ releases: "http://example.org/racer/releases/latest" }),
      component({ releases: "https://user@example.org/x" }),
      component({ repository: "someone/racer-server" }),
      component({ public_key: "" }),
      component({ public_key: "not a key!" }),
      component({ public_key: 7 }),
      component({ name: "" }),
      component({ id: "Server" }),
      component({ extra: 1 }),
      list({ id: "racer", components: [server, server] }),
      list({ id: "racer", components: ["server"] }),
      // Every field is said, even the key that is not there yet.
      list({
        id: "racer",
        components: [{ id: "server", name: "Server", releases: "https://a.b/c" }],
      }),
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

describe("addresses", () => {
  it("are https, or plain http to this PC only", () => {
    for (const good of [
      "https://api.github.com/repos/a/b/releases/latest",
      "https://example.org:8443/x",
      "http://127.0.0.1:8787/racer/releases/latest",
      "http://localhost/x",
      "http://[::1]:9000/x",
    ]) {
      expect(isWebUrl(good), good).toBe(true);
    }
    for (const bad of [
      "http://example.org/x",
      "http://127.0.0.2/x",
      "http://localhost.example.org/x",
      "http://127.0.0.1@example.org/x",
      "https://user@example.org/x",
      "ftp://example.org/x",
      "https://",
      "https:///x",
      "https://example.org/a b",
      "file:///etc/passwd",
      "example.org/x",
    ]) {
      expect(isWebUrl(bad), bad).toBe(false);
    }
  });
});

describe("what is derived from the list", () => {
  const source = (releases, public_key = null) => ({
    id: "server",
    name: "Server",
    releases,
    public_key,
  });
  const racer = {
    id: "racer",
    components: [source("https://example.org/racer/releases/latest")],
    server: { file: "RacerServer.exe", notices: ["LICENSE"] },
  };
  const kart = { id: "kart", components: [], server: null };

  it("imports each game's module into the window's registry, in order", () => {
    const text = registryTs(["racer", "kart"]);
    expect(text).toContain('import { game as racer } from "../../../games/racer/window/index";');
    expect(text).toContain('import { game as kart } from "../../../games/kart/window/index";');
    expect(text).toContain("export const GAMES: readonly GameModule[] = [racer, kart];");
    expect(registryTs([])).toContain("export const GAMES: readonly GameModule[] = [];");
    expect(registryTs([])).not.toContain("game as");
    // Where components come from is read from the list itself, not copied.
    expect(text).toContain('import index from "../../../games/games.json";');
    expect(text).not.toContain("someone/racer-server");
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
    const other = {
      id: "boat",
      components: [
        source("https://example.org/racer/releases/latest"),
        { ...source("https://example.org/maps/releases/latest"), id: "maps" },
      ],
    };
    expect(capability([racer, kart, other]).permissions).toEqual([
      "racer:default",
      "kart:default",
      "boat:default",
    ]);
    expect(capability([]).permissions).toEqual([]);
    expect(capability([kart]).permissions).toEqual(["kart:default"]);
    expect(capability([racer]).windows).toEqual(["main"]);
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
      parseGames(readFileSync(join(root, GAMES_FILE), "utf8")).map((game) => game.id),
    );
    // A game that bundles a server lists it as a component.
    for (const game of games) {
      expect(Boolean(game.server), game.id).toBe(game.components.some((c) => c.id === "server"));
    }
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
      writeFileSync(
        join(copy, GAMES_FILE),
        '{ "games": [{ "id": "ghost", "discord": null, "components": [] }] }\n',
      );
      expect(() => readGames(copy)).toThrow(/games\/ghost\/.* is missing/);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });
});
