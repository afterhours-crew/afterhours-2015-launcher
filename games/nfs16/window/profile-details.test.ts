import { afterEach, expect, it } from "vitest";
import { formatSaved } from "$lib/state/format";
import { game } from "./index";
import { records } from "./state/records.svelte";
import { SAMPLE_PROFILE } from "./state/sample";
import { session } from "./state/session.svelte";

const initial = session.settings;
const initialProfile = records.profile;
const folder = "/saves/player-two";
const remote = { url: "http://192.0.2.1:8080", token: "1".repeat(64) };

afterEach(() => {
  session.settings = initial;
  records.profile = initialProfile;
});

// Spec: GUI-PRO-011 (partly: the game supplies the path and time; rendering is a window check)
it.each([null, remote])("reports the selected source's actual file and last save", (server) => {
  session.settings = { ...initial, data_dir: folder, server };
  records.profile = { kind: "ready", value: SAMPLE_PROFILE };
  expect(game.profileDetails).toEqual([
    ...(server ? [{ label: "Save host", value: server.url }] : []),
    {
      label: server ? "Save file on server" : "Save file",
      value: SAMPLE_PROFILE.save.path,
      path: true,
    },
    { label: "Last saved", value: formatSaved(SAMPLE_PROFILE.save.updated_at_utc!, new Date()) },
  ]);
});

// Spec: GUI-PRO-011 (partly: fallback rows for local, unknown and remote saves)
it("reports the local folder only for this PC when a save file is unavailable", () => {
  records.profile = { kind: "idle" };
  session.settings = { ...initial, data_dir: null, server: null };
  expect(game.profileDetails).toEqual([{ label: "Save location", value: "Unavailable" }]);
  session.settings = { ...initial, data_dir: folder, server: null };
  expect(game.profileDetails).toEqual([{ label: "Save data folder", value: folder, path: true }]);
  session.settings = { ...initial, data_dir: folder, server: remote };
  expect(game.profileDetails).toEqual([
    { label: "Save host", value: remote.url },
    { label: "Save location", value: "Managed by the server" },
  ]);
});
