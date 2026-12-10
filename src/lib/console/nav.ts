// Directional navigation, as the console's directional buttons move the
// highlight: from the highlighted item to the nearest item in that
// direction. Pure geometry, so it is tested without a window.

export type Direction = "up" | "down" | "left" | "right";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const ARROWS: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

function centre(b: Box): { x: number; y: number } {
  return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
}

/** How far apart two ranges are along one axis; 0 when they overlap. */
function gap(a0: number, a1: number, b0: number, b1: number): number {
  if (b0 > a1) return b0 - a1;
  if (a0 > b1) return a0 - b1;
  return 0;
}

/**
 * The index of the box to move to from `from` in `dir`, or -1 when nothing
 * lies that way. A box counts only when it lies beyond `from` in that
 * direction. Distance along the direction counts once; distance across it
 * counts three times, so the highlight prefers the item straight ahead over
 * a nearer one off to the side.
 */
export function nearest(from: Box, boxes: Box[], dir: Direction): number {
  const f = centre(from);
  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((b, i) => {
    const c = centre(b);
    let ahead: boolean;
    let along: number;
    let across: number;
    switch (dir) {
      case "right":
        ahead = c.x > f.x + 1 && b.right > from.right;
        along = Math.max(0, b.left - from.right);
        across = gap(from.top, from.bottom, b.top, b.bottom);
        break;
      case "left":
        ahead = c.x < f.x - 1 && b.left < from.left;
        along = Math.max(0, from.left - b.right);
        across = gap(from.top, from.bottom, b.top, b.bottom);
        break;
      case "down":
        ahead = c.y > f.y + 1 && b.bottom > from.bottom;
        along = Math.max(0, b.top - from.bottom);
        across = gap(from.left, from.right, b.left, b.right);
        break;
      case "up":
        ahead = c.y < f.y - 1 && b.top < from.top;
        along = Math.max(0, from.top - b.bottom);
        across = gap(from.left, from.right, b.left, b.right);
        break;
    }
    if (!ahead) return;
    // Centre distance breaks ties between equally placed boxes.
    const tie = Math.hypot(c.x - f.x, c.y - f.y) / 1000;
    const score = along + across * 3 + tie;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** Step a value by `delta`, kept within [min, max] and on the step grid. */
export function stepValue(
  value: number,
  delta: number,
  min: number,
  max: number,
  step: number,
): number {
  const next = Math.round((value + delta * step - min) / step) * step + min;
  return Math.min(max, Math.max(min, Number(next.toFixed(6))));
}

/** One axis of a scrolling box and an item in it, in the box's content pixels. */
export interface ScrollAxis {
  /** The item's start and size along the axis, from the content's start. */
  itemStart: number;
  itemSize: number;
  /** The visible length of the box and the length of everything in it. */
  view: number;
  content: number;
  /** Where the box is scrolled to now. */
  scroll: number;
  /** No item before or after this one in the box. */
  first: boolean;
  last: boolean;
  /** The least room kept between the item and an edge (a fade, a ring). */
  margin: number;
}

/** The share of the view kept clear past the highlighted item, and its cap. */
export const LOOKAHEAD = 0.3;
export const LOOKAHEAD_MAX = 160;

/**
 * Where to scroll so the highlighted item sits comfortably: with room past
 * it on both sides (30 % of the view, at most 160 px, at least `margin`),
 * so what comes next is in sight and the end of a list shows as the end.
 * The first item scrolls the box to its very start and the last to its
 * very end. An item too large for that room is centred. The box moves
 * only as far as needed; the result is always a reachable position.
 */
export function scrollTarget(a: ScrollAxis): number {
  const max = Math.max(0, a.content - a.view);
  const clamp = (v: number) => Math.min(max, Math.max(0, v));
  if (a.first) return 0;
  if (a.last) return max;
  let room = Math.max(a.margin, Math.min(a.view * LOOKAHEAD, LOOKAHEAD_MAX));
  if (a.itemSize + 2 * room > a.view) room = Math.max(0, (a.view - a.itemSize) / 2);
  const start = a.itemStart - a.scroll;
  const end = start + a.itemSize;
  if (start < room) return clamp(a.itemStart - room);
  if (end > a.view - room) return clamp(a.itemStart + a.itemSize - a.view + room);
  return clamp(a.scroll);
}
