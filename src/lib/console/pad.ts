// A game controller, read the way the console reads one. Buttons act once
// when pressed; the directions (pad or left stick) act once and then repeat
// while held, after a pause, as a held direction does on the console.
// Buttons already held when a controller appears, or when the window comes
// back, do nothing until released, and a press of two face buttons at once
// is dropped rather than guessed at.

export type PadAction =
  | "up"
  | "down"
  | "left"
  | "right"
  | "activate" // Cross / A
  | "back" // Circle / B
  | "square" // Square / X
  | "triangle" // Triangle / Y
  | "previous" // L1 / LB
  | "next" // R1 / RB
  | "options"; // Options / Menu

export type PadFamily = "xbox" | "playstation";

type Pad = Pick<Gamepad, "index" | "id" | "mapping" | "buttons" | "axes">;

/** The "standard" layout's button numbers. */
const BUTTONS: [number, PadAction][] = [
  [0, "activate"],
  [1, "back"],
  [2, "square"],
  [3, "triangle"],
  [4, "previous"],
  [5, "next"],
  [9, "options"],
];
const FACE = new Set<PadAction>(["activate", "back", "square", "triangle"]);
const DIRECTIONS: PadAction[] = ["up", "down", "left", "right"];
const STICK = 0.6;
/** A held direction repeats after this long, then this often. */
export const REPEAT_AFTER = 380;
export const REPEAT_EVERY = 110;

/** Which controller it is, from its name: Sony's are PlayStation; any other is shown as Xbox. */
export function padFamily(id: string): PadFamily {
  if (/xbox|xinput|045e/i.test(id)) return "xbox";
  // Sony's vendor number, or the names its controllers report.
  return /054c|dualsense|dualshock|playstation|^wireless controller/i.test(id)
    ? "playstation"
    : "xbox";
}

/** The key each action stands for, so the rest of the window needs no controller code. */
export const PAD_KEYS: Record<PadAction, string> = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  activate: "Enter",
  back: "Escape",
  square: "p",
  triangle: "t",
  previous: "q",
  next: "e",
  options: "o",
};

export class PadReader {
  private identity: string | null = null;
  private held = new Set<PadAction>();
  /** When each held direction last acted. */
  private since = new Map<PadAction, { first: number; last: number }>();

  /** The actions for this frame. `active`: the window is shown and focused. */
  read(pad: Pad | null, active: boolean, now: number): PadAction[] {
    if (!active || !pad || pad.mapping !== "standard") {
      this.identity = null;
      this.held.clear();
      this.since.clear();
      return [];
    }
    const pressed = (i: number) => pad.buttons[i]?.pressed === true;
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    const held = new Set<PadAction>();
    if (pressed(12) || y < -STICK) held.add("up");
    if (pressed(13) || y > STICK) held.add("down");
    if (pressed(14) || x < -STICK) held.add("left");
    if (pressed(15) || x > STICK) held.add("right");
    for (const [index, action] of BUTTONS) if (pressed(index)) held.add(action);

    const identity = `${pad.index}:${pad.id}`;
    const fresh = identity !== this.identity;
    this.identity = identity;
    const before = this.held;
    this.held = held;
    // A controller just seen: whatever it already holds waits for a release.
    if (fresh) {
      this.since.clear();
      return [];
    }

    const actions: PadAction[] = [];
    const faces = [...held].filter((a) => FACE.has(a) && !before.has(a));
    if (faces.length === 1) actions.push(faces[0]!);
    for (const [, action] of BUTTONS) {
      if (!FACE.has(action) && held.has(action) && !before.has(action)) actions.push(action);
    }
    for (const dir of DIRECTIONS) {
      if (!held.has(dir)) {
        this.since.delete(dir);
        continue;
      }
      const timing = this.since.get(dir);
      if (!before.has(dir) || !timing) {
        this.since.set(dir, { first: now, last: now });
        actions.push(dir);
      } else if (
        now - timing.first >= REPEAT_AFTER &&
        now - timing.last >= (timing.last === timing.first ? REPEAT_AFTER : REPEAT_EVERY)
      ) {
        timing.last = now;
        actions.push(dir);
      }
    }
    return actions;
  }
}

/** The right stick scrolls; below this much tilt it rests. */
export const SCROLL_DEAD_ZONE = 0.2;
/** Pixels a second at full tilt. */
export const SCROLL_SPEED = 1400;

/**
 * How far the right stick scrolls in `ms` milliseconds at tilt `axis`
 * (-1 up to 1 down): nothing in the dead zone, then faster the further it
 * is pushed (eased, so a light push reads line by line).
 */
export function stickScroll(axis: number, ms: number): number {
  const tilt = Math.abs(axis);
  if (tilt < SCROLL_DEAD_ZONE) return 0;
  const strength = (Math.min(tilt, 1) - SCROLL_DEAD_ZONE) / (1 - SCROLL_DEAD_ZONE);
  return Math.sign(axis) * strength * strength * SCROLL_SPEED * (ms / 1000);
}
