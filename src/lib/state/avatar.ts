// A driver's picture: a jdenticon identicon of their name, drawn in the hue
// of the colour they picked on a dark shade of it, cut to a circle. The same
// name always gives the same pattern; the colour changes only its hue.
import type { JdenticonConfig } from "jdenticon";

/** The six picture colours (tokens.css) and their hue in degrees. */
export const AVATAR_HUES: Readonly<Record<string, number>> = {
  style: 333, // #FF5FA8
  speed: 211, // #4DA3FF
  build: 42, // #FFC233
  crew: 151, // #3DD68C
  outlaw: 263, // #A982FF
  peach: 23, // #FF9A5C
};

/** A dark shade of a hue, as #rrggbb (jdenticon takes hex colours). */
export function darkOf(hue: number): string {
  // HSL (hue, 45%, 20%) to RGB.
  const s = 0.45;
  const l = 0.2;
  const k = (n: number) => (n + hue / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const hex = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

/** The identicon settings for a picture colour; unknown colours are "style". */
export function avatarConfig(color: string | null | undefined): JdenticonConfig {
  const hue = AVATAR_HUES[color ?? ""] ?? AVATAR_HUES.style!;
  return {
    hues: [hue],
    lightness: { color: [0.5, 0.78], grayscale: [0.62, 0.86] },
    saturation: { color: 0.8, grayscale: 0.35 },
    // A dark shade of the same hue under the pattern, so the picture is a
    // full circle rather than loose shapes.
    backColor: darkOf(hue),
    // Edge to edge: the round frame cuts the pattern to a full circle.
    padding: 0,
  };
}
