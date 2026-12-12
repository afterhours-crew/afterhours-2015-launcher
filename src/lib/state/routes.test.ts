import { Router } from "./router.svelte";
import { describe, expect, it } from "vitest";
import {
  HOME,
  LAUNCHER_VIEWS,
  formatRoute,
  gameRoute,
  parseRoute,
  settingsPage,
  type GameRoutes,
} from "./routes";

/** Two made-up games: the shell's addresses know no real one. */
const RACER: GameRoutes = {
  id: "racer",
  sections: [
    { id: "garage" },
    { id: "profile", subs: [{ id: "overview" }, { id: "cars" }, { id: "save-data" }] },
    { id: "world" },
    { id: "server" },
    { id: "logs", subs: [{ id: "sessions" }, { id: "viewer" }] },
  ],
};
const KART: GameRoutes = { id: "kart", sections: [{ id: "tracks" }, { id: "world" }] };
const GAMES = [RACER, KART];
const parse = (hash: string) => parseRoute(hash, GAMES);

describe("routes", () => {
  it("parses the launcher's own screens and the Settings pages", () => {
    for (const view of LAUNCHER_VIEWS) {
      expect(parse(`#/${view}`).view).toBe(view);
    }
    expect(parse("#/settings/updates")).toEqual({
      view: "settings",
      game: null,
      section: "updates",
      sub: null,
    });
    expect(parse("#/settings/about").section).toBe("about");
  });

  it("parses a game's sections and their pages", () => {
    expect(parse("#/games/racer/profile/cars")).toEqual({
      view: "game",
      game: "racer",
      section: "profile",
      sub: "cars",
    });
    expect(parse("#/games/racer/profile/save-data").sub).toBe("save-data");
    expect(parse("#/games/racer/logs/viewer").sub).toBe("viewer");
    expect(parse("#/games/kart/tracks")).toEqual({
      view: "game",
      game: "kart",
      section: "tracks",
      sub: null,
    });
  });

  it("opens a view with pages on its first one", () => {
    expect(parse("#/settings").section).toBe("general");
    expect(parse("#/settings/nope").section).toBe("general");
    expect(settingsPage(null)).toBe("general");
    expect(parse("#/games/racer/profile").sub).toBe("overview");
    expect(parse("#/games/racer/logs").sub).toBe("sessions");
    expect(parse("#/games/racer/logs/cars").sub).toBe("sessions");
    // A page of another section does not carry over.
    expect(parse("#/games/racer/profile/viewer").sub).toBe("overview");
    expect(parse("#/games/racer/world/cars").sub).toBeNull();
    expect(gameRoute(RACER, "server", "about").sub).toBeNull();
  });

  it("opens a game's page on its first section, and an unknown section there too", () => {
    expect(parse("#/games/racer")).toMatchObject({ game: "racer", section: "garage" });
    expect(parse("#/games/racer/nope")).toMatchObject({ game: "racer", section: "garage" });
    expect(parse("#/games/kart")).toMatchObject({ game: "kart", section: "tracks" });
  });

  it("opens an address from before games had modules on the first game with that section", () => {
    expect(parse("#/profile/cars")).toEqual(parse("#/games/racer/profile/cars"));
    expect(parse("#/logs")).toEqual(parse("#/games/racer/logs/sessions"));
    expect(parse("#/tracks")).toEqual(parse("#/games/kart/tracks"));
    // Both games have a World: the first one's opens.
    expect(parse("#/world").game).toBe("racer");
  });

  it("still opens the Server screen at its old Host address", () => {
    expect(parse("#/host")).toMatchObject({ view: "game", game: "racer", section: "server" });
    expect(formatRoute(parse("#/host"))).toBe("#/games/racer/server");
  });

  it("sends anything unknown home", () => {
    // The Map screen was removed (2026-12-09); an old link to it goes home.
    for (const hash of ["", "#", "#/", "#/servers", "#/plugins", "#/map", "garbage"]) {
      expect(parse(hash)).toEqual(HOME);
    }
    expect(parse("#/games/boat/garage")).toEqual(HOME);
    expect(parse("#/games")).toEqual(HOME);
    // Without games there are no game pages at all.
    expect(parseRoute("#/profile/cars", [])).toEqual(HOME);
    expect(parseRoute("#/games/racer/garage", [])).toEqual(HOME);
  });

  it("round-trips", () => {
    for (const hash of [
      "#/games/racer/garage",
      "#/games/racer/world",
      "#/games/racer/logs/sessions",
      "#/games/racer/logs/viewer",
      "#/games/racer/profile/overview",
      "#/games/racer/profile/cars",
      "#/games/kart/world",
      "#/settings/general",
      "#/settings/about",
      "#/player/games",
    ]) {
      expect(formatRoute(parse(hash))).toBe(hash);
    }
  });
});

describe("console home", () => {
  it("opens on the games home", () => {
    expect(HOME).toEqual({ view: "home", game: null, section: null, sub: null });
  });

  it("opens a game's setup, and the old first run address as the first game's", () => {
    expect(parse("#/setup/kart")).toEqual({
      view: "setup",
      game: "kart",
      section: null,
      sub: null,
    });
    expect(parse("#/first-run")).toEqual({
      view: "setup",
      game: "racer",
      section: null,
      sub: null,
    });
    expect(parse("#/setup")).toMatchObject({ view: "setup", game: "racer" });
    // No games, nothing to set up.
    expect(parseRoute("#/setup", [])).toEqual(HOME);
  });

  it("round-trips the home, the supported list and a setup", () => {
    for (const hash of ["#/home", "#/add", "#/setup/racer", "#/kit"]) {
      expect(formatRoute(parse(hash))).toBe(hash);
    }
  });

  it("keeps Settings out of a game's sections: it belongs to the launcher", () => {
    expect(parse("#/settings").view).toBe("settings");
    expect(parse("#/games/racer/settings")).toMatchObject({ view: "game", section: "garage" });
  });
});

// Spec: GUI-PRO-016
it("returns from the game's own pages to the profile Games tab when entered there", () => {
  const router = new Router();
  router.use(GAMES);
  router.go("player", "games");
  router.game("racer", "profile", "overview");
  router.game("racer", "profile", "cars");
  router.leaveGame();
  expect(formatRoute(router.route)).toBe("#/player/games");
  router.go("home");
  router.game("kart", "world");
  router.leaveGame();
  expect(router.route).toEqual(HOME);
});
