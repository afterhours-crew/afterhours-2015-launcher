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
