import { describe, expect, it } from "vitest";
import {
  PAD_KEYS,
  PadReader,
  REPEAT_AFTER,
  REPEAT_EVERY,
  SCROLL_SPEED,
  padFamily,
  stickScroll,
} from "./pad";

function pad(pressed: number[] = [], axes: [number, number] = [0, 0], id = "Xbox Wireless") {
  return {
    index: 0,
    id,
    mapping: "standard" as GamepadMappingType,
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: pressed.includes(i),
      touched: false,
      value: pressed.includes(i) ? 1 : 0,
    })),
  };
}

describe("a controller", () => {
  it("acts once per press, and not for what it held when it appeared", () => {
    const reader = new PadReader();
    expect(reader.read(pad([0]), true, 0)).toEqual([]); // held on arrival
    expect(reader.read(pad([0]), true, 16)).toEqual([]);
    expect(reader.read(pad(), true, 32)).toEqual([]);
    expect(reader.read(pad([0]), true, 48)).toEqual(["activate"]);
    expect(reader.read(pad([0]), true, 64)).toEqual([]);
    expect(reader.read(pad([1]), true, 80)).toEqual(["back"]);
  });

  it("maps the shoulders, Options, Square and Triangle", () => {
    const reader = new PadReader();
    reader.read(pad(), true, 0);
    expect(reader.read(pad([4]), true, 16)).toEqual(["previous"]);
    expect(reader.read(pad([5]), true, 32)).toEqual(["next"]);
    expect(reader.read(pad([9]), true, 48)).toEqual(["options"]);
    expect(reader.read(pad([2]), true, 64)).toEqual(["square"]);
    expect(reader.read(pad([3]), true, 80)).toEqual(["triangle"]);
  });

  it("drops two face buttons pressed at once", () => {
    const reader = new PadReader();
    reader.read(pad(), true, 0);
    expect(reader.read(pad([0, 1]), true, 16)).toEqual([]);
  });

  it("repeats a held direction after a pause, from the pad or the stick", () => {
    const reader = new PadReader();
    reader.read(pad(), true, 0);
    expect(reader.read(pad([13]), true, 10)).toEqual(["down"]);
    expect(reader.read(pad([13]), true, 10 + REPEAT_AFTER - 1)).toEqual([]);
    expect(reader.read(pad([13]), true, 10 + REPEAT_AFTER)).toEqual(["down"]);
    expect(reader.read(pad([13]), true, 10 + REPEAT_AFTER + REPEAT_EVERY - 1)).toEqual([]);
    expect(reader.read(pad([13]), true, 10 + REPEAT_AFTER + REPEAT_EVERY)).toEqual(["down"]);
    expect(reader.read(pad(), true, 1000)).toEqual([]);
    expect(reader.read(pad([], [-0.9, 0]), true, 1016)).toEqual(["left"]);
  });

  it("does nothing while the window is not in front, and starts over after", () => {
    const reader = new PadReader();
    reader.read(pad(), true, 0);
    expect(reader.read(pad([0]), false, 16)).toEqual([]);
    expect(reader.read(pad([0]), true, 32)).toEqual([]); // still held from before
  });

  it("tells PlayStation controllers from the rest, and stands for keys", () => {
    expect(padFamily("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)")).toBe(
      "playstation",
    );
    expect(padFamily("Wireless Controller")).toBe("playstation");
    expect(padFamily("Xbox Wireless Controller (Vendor: 045e)")).toBe("xbox");
    expect(padFamily("8BitDo Pro 2")).toBe("xbox");
    expect(PAD_KEYS.activate).toBe("Enter");
    expect(PAD_KEYS.back).toBe("Escape");
  });

  it("scrolls with the right stick: nothing at rest, faster the further it is pushed", () => {
    expect(stickScroll(0.1, 16)).toBe(0);
    expect(stickScroll(-0.15, 16)).toBe(0);
    expect(stickScroll(1, 1000)).toBe(SCROLL_SPEED);
    expect(stickScroll(-1, 1000)).toBe(-SCROLL_SPEED);
    expect(stickScroll(0.6, 1000)).toBeGreaterThan(0);
    expect(stickScroll(0.6, 1000)).toBeLessThan(stickScroll(0.9, 1000));
  });
});
