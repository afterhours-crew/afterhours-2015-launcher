import { describe, expect, it } from "vitest";
import { stepValue, typedValue } from "./stepper";

describe("the number stepper", () => {
  it("reads whole numbers only", () => {
    expect(typedValue("7")).toBe(7);
    expect(typedValue("07")).toBe(7);
    for (const bad of ["", "-1", "1.5", "x", " 3"]) expect(typedValue(bad)).toBeNull();
  });

  it("steps within its bounds", () => {
    expect(stepValue(3, 1, 0, 15)).toBe(4);
    expect(stepValue(3, -1, 0, 15)).toBe(2);
    expect(stepValue(15, 1, 0, 15)).toBe(15);
    expect(stepValue(0, -1, 0, 15)).toBe(0);
  });

  it("starts from Auto at 0 going down and 1 going up", () => {
    expect(stepValue(null, -1, 0, 15)).toBe(0);
    expect(stepValue(null, 1, 0, 15)).toBe(1);
  });

  it("brings a value saved above the maximum down to it", () => {
    expect(stepValue(40, -1, 0, 15)).toBe(15);
  });
});
