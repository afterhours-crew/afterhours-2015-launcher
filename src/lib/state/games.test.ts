import { describe, expect, it } from "vitest";
import { EMPTY_HOME, gameState, railEnds, railStep } from "./games";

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

describe("the empty home", () => {
  it("sends the player to the supported list", () => {
    expect(EMPTY_HOME.title).toBe("Add your first game");
    expect(EMPTY_HOME.body).toMatch(/Pick a game Afterhours supports/);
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
    expect(railEnds(0, 1)).toEqual(["add", "settings"]);
    expect(railEnds(1, 3)).toEqual(["add", "settings"]);
  });

  it("drops Add once every supported game is added", () => {
    expect(railEnds(1, 1)).toEqual(["settings"]);
    expect(railEnds(0, 0)).toEqual(["settings"]);
  });
});
