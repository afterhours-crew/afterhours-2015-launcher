import { afterEach, expect, it } from "vitest";
import { activeProfile } from "./profile";
import { profiles } from "$lib/state/profiles.svelte";
import { emptyProfiles, putProfile } from "$lib/state/profiles";

afterEach(() => {
  profiles.data = emptyProfiles();
});

// Spec: GUI-PRO-013 (partly: the window API returns the active identity and follows display edits)
it("lets games read the same identity after a rename without changing their earlier snapshot", () => {
  expect(activeProfile()).toBeNull();
  profiles.data = putProfile(emptyProfiles(), null, "Player", "crew");
  const original = activeProfile();
  expect(original).toMatchObject({ id: 1, name: "Player", picture: "crew" });

  profiles.data = putProfile(profiles.data, 1, "Driver", "style", "local thumbnail");
  expect(activeProfile()).toEqual({
    id: 1,
    name: "Driver",
    picture: "style",
    image: "local thumbnail",
  });
  expect(original?.name).toBe("Player");
});
