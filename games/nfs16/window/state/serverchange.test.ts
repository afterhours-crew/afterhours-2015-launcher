import { describe, expect, it } from "vitest";
import { serverChangeNotice } from "./serverchange";

describe("after an update", () => {
  it("warns once that the content cache may be rebuilt", () => {
    expect(serverChangeNotice(null, "v0.3.0")).toBeNull();
    expect(serverChangeNotice("v0.3.0", "v0.3.0")).toBeNull();
    expect(serverChangeNotice("v0.3.0", "v0.4.0")).toContain("rebuild");
  });
});
