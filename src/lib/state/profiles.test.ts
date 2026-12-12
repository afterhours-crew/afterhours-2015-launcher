import { describe, expect, it } from "vitest";
import { emptyProfiles, putProfile, removeProfile } from "./profiles";

describe("launcher profiles", () => {
  // Spec: GUI-PRO-001 (partly: the new identity becomes active)
  // Spec: GUI-PRO-007 (partly: trimming, rejecting blank names and preserving the active identity)
  it("creates an active identity and preserves selection when editing someone else", () => {
    const first = putProfile(emptyProfiles(), null, "  Léa  ", "style");
    const both = putProfile(first, null, "Sam", "speed");
    const edited = putProfile(both, 1, "Léa", "outlaw");
    expect(first.people[0]?.name).toBe("Léa");
    expect(edited.active).toBe(2);
    expect(edited.people.map((p) => p.picture)).toEqual(["outlaw", "speed"]);
    expect(() => putProfile(first, null, " ", "crew")).toThrow();
    expect(putProfile(first, 1, "a".repeat(32), "crew").people[0]?.id).toBe(1);
    expect(() => putProfile(first, 1, "a".repeat(33), "crew")).toThrow();
  });

  // Spec: GUI-PRO-010 (partly: fallback selection and retired IDs after removal)
  it("selects a surviving identity and never reuses a removed profile's directory", () => {
    const first = putProfile(emptyProfiles(), null, "One", "crew");
    const second = putProfile(first, null, "Two", "speed");
    expect(removeProfile(second, 1).active).toBe(2);
    const remaining = removeProfile(second, 2);
    expect(remaining.active).toBe(1);
    const empty = removeProfile(remaining, 1);
    expect(empty.active).toBeNull();
    expect(putProfile(empty, null, "Three", "peach").active).toBe(5);
  });
});
