import { describe, expect, it } from "vitest";
import {
  EXAMPLE_GAMES,
  NFS16,
  exampleCards,
  filterGames,
  gameList,
  gameState,
  heroFor,
  nfsCards,
  railStep,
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

describe("game list", () => {
  it("holds Need for Speed alone outside the sample preview", () => {
    expect(gameList(false)).toEqual([NFS16]);
  });

  it("adds one example game per other state in the sample preview", () => {
    const list = gameList(true);
    expect(list[0]).toBe(NFS16);
    expect(list.slice(1).map((g) => g.example)).toEqual(["update", "missing", "coming"]);
  });
});

describe("game state", () => {
  it("is missing until the game folder is chosen", () => {
    expect(gameState(NFS16, { gameChosen: false, updating: false })).toBe("missing");
  });

  it("needs an update while the updater holds Play", () => {
    expect(gameState(NFS16, { gameChosen: true, updating: true })).toBe("update");
  });

  it("is ready otherwise", () => {
    expect(gameState(NFS16, { gameChosen: true, updating: false })).toBe("ready");
  });

  it("keeps an example game's fixed state", () => {
    for (const game of EXAMPLE_GAMES) {
      expect(gameState(game, { gameChosen: true, updating: false })).toBe(game.example);
    }
  });
});

describe("hero", () => {
  it("uses the launch bar's Play for a ready game", () => {
    const hero = heroFor(NFS16, "ready", idle);
    expect(hero.primary.label).toBe(idle.play.label);
    expect(hero.primary.action).toEqual({ kind: "play", action: idle.play.action });
    expect(hero.primary.disabled).toBe(idle.play.disabled);
    expect(hero.primary.accent).toBe(true);
    expect(hero.kicker).toBe(idle.stateLine);
    expect(hero.body).toContain("Ventura Bay");
  });

  it("sends a missing game to Settings instead of Play", () => {
    const hero = heroFor(NFS16, "missing", idle);
    expect(hero.primary.label).toBe("Choose game folder");
    expect(hero.primary.action).toEqual({ kind: "go", view: "settings" });
    expect(hero.primary.accent).toBe(false);
  });

  it("never lets an example game start anything", () => {
    for (const game of EXAMPLE_GAMES) {
      const hero = heroFor(game, game.example!, null);
      expect(hero.primary.disabled).toBe(true);
      expect(hero.primary.action).toEqual({ kind: "none" });
      expect(hero.primary.title).toMatch(/Example/);
    }
  });

  it("says a coming game is coming, never with colour alone", () => {
    const hero = heroFor(EXAMPLE_GAMES[2]!, "coming", null);
    expect(hero.kicker).toBe("Coming in a future update");
    expect(hero.dot).toBe("soon");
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

  it("gives example cards nowhere to go", () => {
    expect(exampleCards("coming").every((c) => c.go === null)).toBe(true);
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

describe("library filter", () => {
  const games = [
    { id: "a", state: "ready" as const },
    { id: "b", state: "update" as const },
    { id: "c", state: "ready" as const },
  ];

  it("keeps every game under All", () => {
    expect(filterGames(games, "all")).toHaveLength(3);
  });

  it("keeps only the games in the chosen state", () => {
    expect(filterGames(games, "ready").map((g) => g.id)).toEqual(["a", "c"]);
    expect(filterGames(games, "missing")).toEqual([]);
  });
});
