import { describe, expect, it } from "vitest";
import {
  HOME,
  LAUNCHER_VIEWS,
  NAV,
  VIEWS,
  formatRoute,
  navItems,
  parseRoute,
  sectionFor,
} from "./routes";

describe("routes", () => {
  it("parses every view and their sections", () => {
    for (const view of VIEWS) {
      expect(parseRoute(`#/${view}`).view).toBe(view);
    }
    expect(parseRoute("#/settings/updates")).toEqual({
      view: "settings",
      section: "updates",
    });
    expect(parseRoute("#/settings/about").section).toBe("about");
    expect(parseRoute("#/profile/cars").section).toBe("cars");
    expect(parseRoute("#/profile/save-data").section).toBe("save-data");
    expect(parseRoute("#/profile/edit-driver").section).toBe("edit-driver");
    expect(parseRoute("#/logs/viewer").section).toBe("viewer");
  });

  it("opens a view with sub-views on its first one", () => {
    expect(parseRoute("#/settings").section).toBe("general");
    expect(parseRoute("#/settings/nope").section).toBe("general");
    expect(parseRoute("#/profile").section).toBe("overview");
    expect(parseRoute("#/logs").section).toBe("sessions");
    expect(parseRoute("#/logs/cars").section).toBe("sessions");
    // A section of another view does not carry over.
    expect(parseRoute("#/profile/updates").section).toBe("overview");
    expect(parseRoute("#/world/cars").section).toBeNull();
    expect(sectionFor("server", "about")).toBeNull();
    expect(parseRoute("#/logs/connections").section).toBe("connections");
  });

  it("still opens the Server screen at its old Host address", () => {
    expect(parseRoute("#/host")).toEqual({ view: "server", section: null });
    expect(formatRoute(parseRoute("#/host"))).toBe("#/server");
  });

  it("sends anything unknown home", () => {
    // The Map screen was removed (2026-12-09); an old link to it goes home.
    for (const hash of ["", "#", "#/", "#/servers", "#/plugins", "#/map", "garbage"]) {
      expect(parseRoute(hash)).toEqual(HOME);
    }
  });

  it("round-trips", () => {
    for (const hash of [
      "#/garage",
      "#/world",
      "#/mods",
      "#/logs/sessions",
      "#/logs/viewer",
      "#/profile/overview",
      "#/profile/cars",
      "#/settings/general",
      "#/settings/about",
    ]) {
      expect(formatRoute(parseRoute(hash))).toBe(hash);
    }
  });

  it("lists a game's sections in the designed order", () => {
    expect(NAV.map((n) => n.label)).toEqual([
      "Overview",
      "Driver",
      "World",
      "Mods",
      "Server",
      "Logs",
      "Game files",
    ]);
  });
});

describe("console home", () => {
  it("opens on the games home", () => {
    expect(HOME).toEqual({ view: "home", section: null });
  });

  it("opens the old first run address as the game's setup", () => {
    expect(parseRoute("#/first-run")).toEqual({ view: "setup", section: null });
  });

  it("round-trips the home, the supported list and the setup", () => {
    for (const hash of ["#/home", "#/add", "#/setup"]) {
      expect(formatRoute(parseRoute(hash))).toBe(hash);
    }
  });

  it("keeps Settings out of a game's sections: it belongs to the launcher", () => {
    const ids = navItems(() => true).map((n) => n.id);
    expect(ids).not.toContain("settings");
    expect(ids.every((id) => !LAUNCHER_VIEWS.has(id))).toBe(true);
  });
});
