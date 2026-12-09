// A driver's picture: a jdenticon identicon of their name, drawn in the hue
// of the colour they picked, on no background. The same name always gives
// the same pattern; the colour changes only its hue.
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

/** The identicon settings for a picture colour; unknown colours are "style". */
export function avatarConfig(color: string | null | undefined): JdenticonConfig {
  const hue = AVATAR_HUES[color ?? ""] ?? AVATAR_HUES.style!;
  return {
    hues: [hue],
    lightness: { color: [0.5, 0.78], grayscale: [0.62, 0.86] },
    saturation: { color: 0.8, grayscale: 0.35 },
    backColor: "#0000",
    // Room round the pattern, so the round frame does not cut it.
    padding: 0.16,
  };
}
