import { toSvg } from "jdenticon";
import { describe, expect, it } from "vitest";
import { AVATAR_HUES, avatarConfig } from "./avatar";

describe("the driver picture", () => {
  it("takes its hue from the picked colour, pink when the colour is unknown", () => {
    expect(avatarConfig("speed").hues).toEqual([AVATAR_HUES.speed]);
    expect(avatarConfig("crew").hues).toEqual([AVATAR_HUES.crew]);
    expect(avatarConfig("nope").hues).toEqual([AVATAR_HUES.style]);
    expect(avatarConfig(null).hues).toEqual([AVATAR_HUES.style]);
  });

  it("is the same picture for the same name and colour, with no background", () => {
    const a = toSvg("Snow", 64, avatarConfig("speed"));
    expect(toSvg("Snow", 64, avatarConfig("speed"))).toBe(a);
    expect(toSvg("Driver", 64, avatarConfig("speed"))).not.toBe(a);
    expect(a).not.toMatch(/<rect[^>]*fill="#000000"/);
  });
});
