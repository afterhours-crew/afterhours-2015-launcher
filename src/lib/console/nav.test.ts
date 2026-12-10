import { describe, expect, it } from "vitest";
import { nearest, scrollTarget, stepValue, type Box, type ScrollAxis } from "./nav";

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

describe("comfortable scrolling", () => {
  // A 500 px view over 1500 px of 60 px rows; 30 % of the view is 150 px.
  const axis = (over: Partial<ScrollAxis>): ScrollAxis => ({
    itemStart: 0,
    itemSize: 60,
    view: 500,
    content: 1500,
    scroll: 0,
    first: false,
    last: false,
    margin: 8,
    ...over,
  });

  it("keeps room past the item moving down, so the next one shows", () => {
    // The item's end at 420 of 500 leaves 80 px: scroll until 150 px are left.
    expect(scrollTarget(axis({ itemStart: 360 }))).toBe(70);
  });

  it("keeps room before the item moving up", () => {
    // 600 - 550 = 50 px above it: scroll back until 150 px show.
    expect(scrollTarget(axis({ itemStart: 600, scroll: 550 }))).toBe(450);
  });

  it("leaves the box alone while the item already has its room", () => {
    expect(scrollTarget(axis({ itemStart: 400, scroll: 200 }))).toBe(200);
  });

  it("scrolls to the very start for the first item and the very end for the last", () => {
    expect(scrollTarget(axis({ itemStart: 40, scroll: 300, first: true }))).toBe(0);
    expect(scrollTarget(axis({ itemStart: 1400, scroll: 300, last: true }))).toBe(1000);
  });

  it("caps the room at 160 px in a tall view and never below the margin", () => {
    // 30 % of 1000 is 300, capped to 160.
    expect(scrollTarget(axis({ view: 1000, content: 3000, itemStart: 900 }))).toBe(120);
    // 30 % of a 70 px view is 21, so the 24 px margin wins: 190 + 20 - 70 + 24.
    expect(scrollTarget(axis({ view: 70, itemSize: 20, itemStart: 190, margin: 24 }))).toBe(164);
  });

  it("centres an item too large for the room", () => {
    // 300 px item in a 500 px view: 100 px either side.
    expect(scrollTarget(axis({ itemSize: 300, itemStart: 800 }))).toBe(700);
  });

  it("never scrolls past either end", () => {
    expect(scrollTarget(axis({ itemStart: 100, scroll: 0 }))).toBe(0);
    expect(scrollTarget(axis({ itemStart: 1400, scroll: 1000 }))).toBe(1000);
    expect(scrollTarget(axis({ content: 300, itemStart: 200 }))).toBe(0);
  });
});
