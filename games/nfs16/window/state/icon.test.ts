import { describe, expect, it } from "vitest";
import { iconMime } from "./icon";

describe("game icon", () => {
  it("tells a PNG from an .ico by its signature", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
    expect(iconMime(png)).toBe("image/png");
    expect(iconMime(new Uint8Array([0, 0, 1, 0, 1, 0]))).toBe("image/x-icon");
    expect(iconMime(new Uint8Array([]))).toBe("image/x-icon");
  });
});
