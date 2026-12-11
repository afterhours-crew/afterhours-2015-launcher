import { describe, expect, it } from "vitest";
import {
  EMPTY_HERO,
  NFS16,
  SUPPORTED,
  addedGames,
  gameState,
  heroFor,
  iconMime,
  nfsCards,
  railEnds,
  railStep,
  supportedGame,
} from "./games";
import { launchBarModel } from "./launchbar";

const idle = launchBarModel({
  platform: "windows",
  serverReady: true,
  updating: false,
  gameChosen: true,
  status: null,
  running: false,
  canPlay: true,
});

describe("games", () => {
  it("supports Need for Speed (2015)", () => {
    expect(SUPPORTED).toContain(NFS16);
    expect(supportedGame("nfs16")).toBe(NFS16);
    expect(supportedGame("unknown")).toBeNull();
  });

  it("starts with no games on the rail", () => {
    expect(addedGames(new Set())).toEqual([]);
  });

  it("puts a game on the rail once it is added", () => {
    expect(addedGames(new Set(["nfs16"]))).toEqual([NFS16]);
    expect(addedGames(new Set(["unknown"]))).toEqual([]);
  });
});

describe("game state", () => {
  it("is missing when the game folder is gone", () => {
    expect(gameState({ gameChosen: false, updating: false })).toBe("missing");
  });

  it("needs an update while the updater holds Play", () => {
    expect(gameState({ gameChosen: true, updating: true })).toBe("update");
  });

  it("is ready otherwise", () => {
    expect(gameState({ gameChosen: true, updating: false })).toBe("ready");
  });
});

describe("hero", () => {
  it("sends an empty home to the supported list", () => {
    expect(EMPTY_HERO.primary.label).toBe("Add a game");
    expect(EMPTY_HERO.primary.action).toEqual({ kind: "go", view: "add" });
  });

  it("uses the launch bar's Play for a ready game", () => {
    const hero = heroFor(NFS16, "ready", idle);
    expect(hero.title).toBe(NFS16.name);
    expect(hero.primary.label).toBe(idle.play.label);
    expect(hero.primary.action).toEqual({ kind: "play", action: idle.play.action });
    expect(hero.primary.disabled).toBe(idle.play.disabled);
    expect(hero.primary.accent).toBe(true);
    expect(hero.kicker).toBe(idle.stateLine);
    expect(hero.body).toContain("Ventura Bay");
  });

  it("sends a game whose folder is gone back to its setup", () => {
    const hero = heroFor(NFS16, "missing", idle);
    expect(hero.primary.label).toBe("Set up again");
    expect(hero.primary.action).toEqual({ kind: "go", view: "setup" });
    expect(hero.primary.accent).toBe(false);
  });
});

describe("cards", () => {
  it("shows the save's facts and links each card to its tab", () => {
    const cards = nfsCards({
      serverLine: "Ready",
      serverDot: "ready",
      serverSummary: "This PC",
      level: 18,
      bank: "$250,000",
      cars: 1,
      last: { title: "Last session", state: "Ended normally", when: "2 h ago" },
    });
    expect(cards.map((c) => c.title)).toEqual(["Ready", "18", "$250,000", "Ended normally"]);
    expect(cards[1]!.sub).toBe("1 car in your garage");
    expect(cards.map((c) => c.go)).toEqual(["server", "profile", "profile", "logs"]);
  });

  it("says what is missing without a save or a session", () => {
    const cards = nfsCards({
      serverLine: "Ready",
      serverDot: "ready",
      serverSummary: "",
      level: null,
      bank: null,
      cars: null,
      last: null,
    });
    expect(cards.map((c) => c.title)).toEqual([
      "Ready",
      "No save yet",
      "No save yet",
      "No sessions yet",
    ]);
  });

  it("splits a long server line into the state and what comes next", () => {
    const [server] = nfsCards({
      serverLine: "Server stopped · Play will start it",
      serverDot: null,
      serverSummary: "Offline · this PC only",
      level: null,
      bank: null,
      cars: null,
      last: null,
    });
    expect(server!.title).toBe("Server stopped");
    expect(server!.sub).toBe("Play will start it");
  });
});

describe("rail keys", () => {
  it("moves one tile and stops at the ends", () => {
    expect(railStep(0, "ArrowRight", 4)).toBe(1);
    expect(railStep(3, "ArrowRight", 4)).toBe(3);
    expect(railStep(0, "ArrowLeft", 4)).toBe(0);
    expect(railStep(2, "Home", 4)).toBe(0);
    expect(railStep(0, "End", 4)).toBe(3);
  });

  it("ignores other keys and an empty rail", () => {
    expect(railStep(1, "Enter", 4)).toBeNull();
    expect(railStep(0, "ArrowRight", 0)).toBeNull();
  });
});

describe("rail ends", () => {
  it("shows Add while a supported game is still to be added, then Settings", () => {
    expect(railEnds(0)).toEqual(["add", "settings"]);
    expect(railEnds(SUPPORTED.length - 1)).toEqual(["add", "settings"]);
  });

  it("drops Add once every supported game is added", () => {
    expect(railEnds(SUPPORTED.length)).toEqual(["settings"]);
  });
});

describe("game icon", () => {
  it("tells a PNG from an .ico by its signature", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
    expect(iconMime(png)).toBe("image/png");
    expect(iconMime(new Uint8Array([0, 0, 1, 0, 1, 0]))).toBe("image/x-icon");
    expect(iconMime(new Uint8Array([]))).toBe("image/x-icon");
  });
});
