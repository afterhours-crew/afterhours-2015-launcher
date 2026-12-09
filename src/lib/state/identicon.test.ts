import { describe, expect, it } from "vitest";
import { TILE, identicon, nameHash } from "./identicon";

describe("the driver picture drawn from a name", () => {
  it("is the same every time for the same name, however it is typed", () => {
    expect(identicon("Snow")).toEqual(identicon("Snow"));
    expect(identicon("  snow ")).toEqual(identicon("SNOW"));
    expect(nameHash("Snow")).toBe(nameHash(" snow"));
  });

  it("differs between names", () => {
    const names = [
      "Snow",
      "Driver",
      "Amy",
      "Spike",
      "Manu",
      "Robyn",
      "Travis",
      "Ava",
      "Max",
      "Kai",
    ];
    const drawn = new Set(names.map((name) => JSON.stringify(identicon(name))));
    expect(drawn.size).toBe(names.length);
  });

  it("is the left half of a mirrored 4 × 4 grid of tiles, never too sparse to read", () => {
    for (const name of ["Snow", "Driver", "x", "", "Ventura Bay", "a", "b", "c"]) {
      const { tiles } = identicon(name);
      expect(tiles.length).toBeGreaterThanOrEqual(4);
      expect(tiles.length).toBeLessThanOrEqual(8);
      const places = new Set(tiles.map((t) => `${t.x},${t.y}`));
      expect(places.size).toBe(tiles.length);
      for (const tile of tiles) {
        expect([0, TILE]).toContain(tile.x);
        expect([0, TILE, 2 * TILE, 3 * TILE]).toContain(tile.y);
      }
    }
  });
});
