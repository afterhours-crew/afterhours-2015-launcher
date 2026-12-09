import { describe, expect, it } from "vitest";
import { nearest, stepValue, type Box } from "./nav";

const box = (left: number, top: number, w = 100, h = 40): Box => ({
  left,
  top,
  right: left + w,
  bottom: top + h,
});

describe("directional navigation", () => {
  // A settings page: a menu column on the left, rows on the right.
  const menu = [box(0, 0, 200), box(0, 50, 200), box(0, 100, 200)];
  const rows = [box(300, 0, 600), box(300, 50, 600), box(300, 100, 600)];
  const all = [...menu, ...rows];

  it("moves down a column to the next item", () => {
    expect(nearest(menu[0]!, all, "down")).toBe(1);
    expect(nearest(rows[1]!, all, "down")).toBe(5);
  });

  it("moves across to the item on the same line", () => {
    expect(nearest(menu[1]!, all, "right")).toBe(4);
    expect(nearest(rows[2]!, all, "left")).toBe(2);
  });

  it("finds nothing past the edge", () => {
    expect(nearest(menu[0]!, all, "up")).toBe(-1);
    expect(nearest(menu[0]!, all, "left")).toBe(-1);
    expect(nearest(rows[2]!, all, "down")).toBe(-1);
  });

  it("prefers the item straight ahead over a nearer one off to the side", () => {
    const from = box(0, 0);
    const offSide = box(110, 200); // close horizontally, far below
    const ahead = box(400, 0); // further, but on the same line
    expect(nearest(from, [offSide, ahead], "right")).toBe(1);
  });

  it("walks a keyboard grid key by key", () => {
    const keys = Array.from({ length: 20 }, (_, i) =>
      box((i % 10) * 50, Math.floor(i / 10) * 50, 44, 44),
    );
    expect(nearest(keys[0]!, keys, "right")).toBe(1);
    expect(nearest(keys[3]!, keys, "down")).toBe(13);
    expect(nearest(keys[13]!, keys, "up")).toBe(3);
    expect(nearest(keys[9]!, keys, "right")).toBe(-1);
  });
});

describe("slider steps", () => {
  it("steps within bounds", () => {
    expect(stepValue(5, 1, 0, 10, 1)).toBe(6);
    expect(stepValue(10, 1, 0, 10, 1)).toBe(10);
    expect(stepValue(0, -1, 0, 10, 1)).toBe(0);
  });

  it("keeps to the step grid", () => {
    expect(stepValue(0.3, 1, 0, 1, 0.1)).toBe(0.4);
    expect(stepValue(47, 1, 0, 100, 5)).toBe(50);
  });
});
