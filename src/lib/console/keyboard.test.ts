import { describe, expect, it } from "vitest";
import { keys, press } from "./keyboard";

describe("on-screen keyboard", () => {
  it("has a number row and three letter rows of eleven keys", () => {
    const rows = keys("abc", false);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.length === 11)).toBe(true);
    expect(rows[1]!.slice(0, 3)).toEqual(["q", "w", "e"]);
  });

  it("capitalises letters with Shift, and nothing else", () => {
    const rows = keys("abc", true);
    expect(rows[1]![0]).toBe("Q");
    expect(rows[0]![0]).toBe("1");
    expect(rows[2]![9]).toBe("'");
  });

  it("switches to symbols", () => {
    expect(keys("symbols", false)[1]![0]).toBe("-");
  });

  it("types, and Shift lasts for one letter", () => {
    let s = press({ text: "", shift: false }, "shift");
    s = press(s, "A");
    expect(s).toEqual({ text: "A", shift: false });
    s = press(s, "b");
    s = press(s, "space");
    expect(s.text).toBe("Ab ");
  });

  it("deletes the last character", () => {
    expect(press({ text: "abc", shift: false }, "delete").text).toBe("ab");
    expect(press({ text: "", shift: false }, "delete").text).toBe("");
  });

  it("stops at the maximum length", () => {
    const s = press({ text: "abcd", shift: false }, "e", 4);
    expect(s.text).toBe("abcd");
  });
});
