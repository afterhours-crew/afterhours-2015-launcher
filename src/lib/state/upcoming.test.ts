import { describe, expect, it } from "vitest";
import { UPCOMING, listSentence, listText } from "./upcoming";

describe("coming in a future update", () => {
  it("uses one label everywhere", () => {
    expect(UPCOMING).toBe("Coming in a future update");
  });

  it("lists what is coming as plain English", () => {
    expect(listText([])).toBe("");
    expect(listText(["cops"])).toBe("cops");
    expect(listText(["traffic up to 5x", "cops"])).toBe("traffic up to 5x and cops");
    expect(listText(["a", "b", "c"])).toBe("a, b and c");
    expect(listSentence(["traffic up to 5x", "cops"])).toBe("Traffic up to 5x and cops.");
    expect(listSentence([])).toBe("");
  });
});
