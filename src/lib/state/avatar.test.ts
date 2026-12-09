import { toSvg } from "jdenticon";
import { describe, expect, it } from "vitest";
import { AVATAR_HUES, avatarConfig, darkOf } from "./avatar";

describe("the driver picture", () => {
  it("takes its hue from the picked colour, pink when the colour is unknown", () => {
    expect(avatarConfig("speed").hues).toEqual([AVATAR_HUES.speed]);
    expect(avatarConfig("crew").hues).toEqual([AVATAR_HUES.crew]);
    expect(avatarConfig("nope").hues).toEqual([AVATAR_HUES.style]);
    expect(avatarConfig(null).hues).toEqual([AVATAR_HUES.style]);
  });

  it("is the same picture for the same name and colour, on a dark shade of that colour", () => {
    const a = toSvg("Snow", 64, avatarConfig("speed"));
    expect(toSvg("Snow", 64, avatarConfig("speed"))).toBe(a);
    expect(toSvg("Driver", 64, avatarConfig("speed"))).not.toBe(a);
    expect(avatarConfig("speed").backColor).toBe(darkOf(AVATAR_HUES.speed!));
    expect(darkOf(0)).toBe("#4a1c1c");
    expect(darkOf(120)).toMatch(/^#1c4a1c$/);
  });
});
