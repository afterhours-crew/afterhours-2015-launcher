import { afterEach, expect, it } from "vitest";
import { profiles } from "$lib/state/profiles.svelte";
import { emptyProfiles, putProfile } from "$lib/state/profiles";
import { emptySettings } from "../api/types";
import { driverPicture } from "./driver-picture";
import { sampleDriver } from "./preview";
import { session } from "./session.svelte";

afterEach(() => {
  profiles.data = emptyProfiles();
  session.settings = emptySettings();
});

// Spec: GUI-PRO-015 (partly: driver screens, picture source and profile changes)
it("follows the active local picture and honours the driver's saved colour choice", () => {
  profiles.data = putProfile(emptyProfiles(), null, "Nova", "crew", "portrait-1");
  expect(driverPicture()).toBe("portrait-1");
  profiles.data = putProfile(profiles.data, 1, "Nova", "crew", "portrait-2");
  expect(driverPicture()).toBe("portrait-2");
  session.settings.use_driver_color = true;
  expect(driverPicture()).toBeUndefined();
  expect(driverPicture(false)).toBe("portrait-2");
  session.settings.server = { url: "http://192.0.2.1:8000", token: "" };
  expect(driverPicture(false)).toBeUndefined();
  session.settings = emptySettings();
  profiles.data = putProfile(profiles.data, null, "Other", "style");
  expect(driverPicture()).toBeUndefined();
});

// Spec: GUI-PRO-013 (partly: the browser setup fixture follows the native driver defaults)
it("preserves saved driver choices and fits the suggested name to the account", () => {
  const person = { id: 1, name: "界".repeat(12), picture: "crew", image: "pic" } as const;
  const settings = emptySettings();
  expect(sampleDriver(settings, person)).toEqual({
    name: "界".repeat(10),
    avatar: "crew",
    image: "pic",
  });
  settings.player_name = "-Night Driver";
  settings.avatar = "speed";
  expect(sampleDriver(settings, person)).toEqual({
    name: "-Night Driver",
    avatar: "speed",
    image: "pic",
  });
  expect(sampleDriver(emptySettings(), null)).toEqual({ name: "Driver", avatar: "style" });
});
