// A driver's picture drawn from their name: an abstract emblem, the same
// every time for the same name and different for different names. A 4 × 4
// grid of geometric tiles, mirrored left to right so it reads as one mark:
// each tile of the left half is empty or one of a quarter circle, a half
// circle, a triangle, a square or a dot, turned a quarter at a time, in one
// of three shades of the chosen colour. No background: the tiles are the
// picture.

export type Shade = "base" | "light" | "dark";
export type TileKind = "quarter" | "half" | "triangle" | "square" | "dot";

export interface Tile {
  kind: TileKind;
  /** The tile's top-left corner, in a 100 × 100 box (tiles are 25 wide). */
  x: number;
  y: number;
  /** Quarter turns about the tile's centre: 0 to 3. */
  turn: 0 | 1 | 2 | 3;
  shade: Shade;
}

export interface Identicon {
  /** The left half; the right half is its mirror image. */
  tiles: Tile[];
}

export const TILE = 25;

/** 32-bit FNV-1a of the name as it would be typed again: trimmed, lower case. */
export function nameHash(name: string): number {
  let hash = 0x811c9dc5;
  for (const char of name.trim().toLowerCase()) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A small seeded random source (mulberry32): the same seed, the same draws. */
function draws(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS: readonly TileKind[] = ["quarter", "quarter", "half", "triangle", "square", "dot"];
const SHADES: readonly Shade[] = ["base", "base", "light", "dark"];

/** The emblem for a name. */
export function identicon(name: string): Identicon {
  const next = draws(nameHash(name));
  const choose = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
  const tiles: Tile[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      // About a third of the tiles stay empty, so the mark has a shape of
      // its own rather than filling the square.
      if (next() < 0.32) continue;
      tiles.push({
        kind: choose(KINDS),
        x: col * TILE,
        y: row * TILE,
        turn: choose([0, 1, 2, 3] as const),
        shade: choose(SHADES),
      });
    }
  }
  // Never too sparse to read: at least four tiles, placed on the middle
  // column first, where the mirror joins them.
  for (let row = 0; tiles.length < 4 && row < 4; row++) {
    if (!tiles.some((t) => t.x === TILE && t.y === row * TILE)) {
      tiles.push({ kind: "square", x: TILE, y: row * TILE, turn: 0, shade: "base" });
    }
  }
  return { tiles };
}
