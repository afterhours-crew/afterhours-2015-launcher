import { describe, expect, it } from "vitest";
import type { ModsReport } from "../api/types";
import {
  activeMods,
  builtModCount,
  emptyPackNote,
  firstChoice,
  kindNote,
  linkText,
  modChoices,
  modRows,
  packOf,
  packProblem,
  packStateLabel,
  packsWith,
  canPlayPack,
  playNote,
  playProblem,
  summaryLine,
} from "./mods";
import { SAMPLE_MODS } from "./sample";

const EMPTY: ModsReport = {
  mod_data: "C:\\Game\\ModData",
  packs: [],
  manager: null,
  library: null,
};

describe("the mods summary", () => {
  it("counts packs and mod files, or says nothing when there are none", () => {
    expect(summaryLine(SAMPLE_MODS)).toBe("3 packs · 7 mod files");
    expect(summaryLine(EMPTY)).toBeNull();
    expect(summaryLine({ ...EMPTY, library: { dir: "x", mods: [] } })).toBe("0 mod files");
  });
});

describe("the list's choices", () => {
  it("are each pack by name, then every mod file", () => {
    expect(modChoices(SAMPLE_MODS)).toEqual([
      { value: "pack:Night Drive", label: "Night Drive" },
      { value: "pack:Testing", label: "Testing" },
      { value: "pack:Editor", label: "Editor" },
      { value: "files", label: "All Mod Files" },
    ]);
    expect(modChoices({ ...SAMPLE_MODS, library: null }).map((c) => c.value)).not.toContain(
      "files",
    );
  });

  it("open on the pack the game plays with, else the first ready pack, else the first choice", () => {
    expect(firstChoice(SAMPLE_MODS)).toBe("pack:Night Drive");
    expect(firstChoice(SAMPLE_MODS, "Testing")).toBe("pack:Testing");
    expect(firstChoice(SAMPLE_MODS, "Gone")).toBe("pack:Night Drive");
    const notReady = { ...SAMPLE_MODS, packs: SAMPLE_MODS.packs.slice(2) };
    expect(firstChoice(notReady)).toBe("pack:Editor");
    expect(firstChoice({ ...EMPTY, library: SAMPLE_MODS.library })).toBe("files");
    expect(firstChoice(EMPTY)).toBeNull();
  });

  it("find their pack", () => {
    expect(packOf(SAMPLE_MODS, "pack:Testing")?.name).toBe("Testing");
    expect(packOf(SAMPLE_MODS, "files")).toBeNull();
    expect(packOf(SAMPLE_MODS, "pack:Gone")).toBeNull();
  });
});

describe("a pack's rows", () => {
  it("keep load order and take titles from the mod files", () => {
    const rows = modRows(SAMPLE_MODS, "pack:Night Drive");
    expect(rows.map((r) => [r.title, r.version, r.status])).toEqual([
      ["Neon Nights Lighting", "2.1", "In this pack"],
      ["Wet Road Reflections", "1.0", "In this pack"],
      ["Clean HUD", "0.9", "In this pack"],
    ]);
    expect(rows[0]!.details?.author).toBe("Sample Author");
  });

  it("say which mods changed in Frosty since the pack was built", () => {
    const rows = modRows(SAMPLE_MODS, "pack:Testing");
    expect(rows[0]!.version).toBe("2.0");
    expect(rows.map((r) => [r.title, r.status, r.tone])).toEqual([
      ["Neon Nights Lighting", "In this pack", "plain"],
      ["Warm Garage Lights", "Switched off after this build", "warn"],
      // The pack never recorded it; the mod file names it.
      ["Ventura Bay Signs", "Switched on after this build", "warn"],
    ]);
  });

  it("fall back to the pack's record, then the file name, without the mods folder", () => {
    const report = { ...SAMPLE_MODS, library: null };
    const rows = modRows(report, "pack:Testing");
    expect(rows.map((r) => r.title)).toEqual([
      "Neon Nights Lighting",
      "Warm Garage Lights",
      "sign_pack.fbmod",
    ]);
    expect(rows.every((r) => r.details === null)).toBe(true);
    // Version 2.0 is what the pack was built with.
    expect(rows[0]!.version).toBe("2.0");
  });

  it("are empty for an unknown choice", () => {
    expect(modRows(SAMPLE_MODS, null)).toEqual([]);
    expect(modRows(SAMPLE_MODS, "pack:Gone")).toEqual([]);
  });
});

describe("every mod file", () => {
  it("says which packs use each file and flags files Frosty won't apply", () => {
    const rows = modRows(SAMPLE_MODS, "files");
    const status = Object.fromEntries(rows.map((r) => [r.file, [r.status, r.tone]]));
    expect(status).toEqual({
      "clean_hud.fbmod": ["In Night Drive", "plain"],
      "neon_nights.fbmod": ["In 2 packs", "plain"],
      "old_tune.fbmod": ["No recorded pack", "soft"],
      "payback_wheels.fbmod": ["For another game", "warn"],
      "sign_pack.fbmod": ["No recorded pack", "soft"],
      "garage_lights.fbmod": ["In Testing", "plain"],
      "wet_roads.fbmod": ["In Night Drive", "plain"],
    });
    expect(rows.find((r) => r.file === "old_tune.fbmod")!.title).toBe("old_tune.fbmod");
    expect(packsWith(SAMPLE_MODS, "NEON_NIGHTS.FBMOD")).toEqual(["Night Drive", "Testing"]);
  });

  it("explain the files whose details are missing", () => {
    const files = SAMPLE_MODS.library!.mods;
    expect(kindNote(files.find((f) => f.kind === "legacy")!)).toMatch(/older Frosty format/);
    expect(kindNote(files.find((f) => f.kind === "other-game")!)).toMatch(/made for NFSPayback/);
    expect(kindNote(files[0]!)).toBeNull();
  });
});

describe("pack states", () => {
  it("have labels and explain what to do", () => {
    const [ready, changed, other] = SAMPLE_MODS.packs;
    expect(packStateLabel(ready!.state)).toBe("Ready");
    expect(packProblem(ready!)).toBeNull();
    expect(packProblem(changed!)).toMatch(/selection or load order/);
    expect(packStateLabel(other!.state)).toBe("Built for another copy of the game");
    expect(packProblem(other!)).toMatch(/another game folder/);
    expect(packProblem({ ...ready!, state: "incomplete" })).toMatch(/Build incomplete/);
    expect(packProblem({ ...ready!, state: "outdated" })).toMatch(/Game version mismatch/);
    expect(packProblem({ ...ready!, state: "not-built" })).toMatch(/once in Frosty/);
  });
});

describe("mod page links", () => {
  it("show web addresses short and nothing else", () => {
    expect(linkText("https://www.nexusmods.com/needforspeed2016/mods/34/")).toBe(
      "nexusmods.com/needforspeed2016/mods/34",
    );
    expect(linkText("javascript:alert(1)")).toBeNull();
    expect(linkText("not a link")).toBeNull();
    expect(linkText(null)).toBeNull();
  });
});

describe("playing with a pack", () => {
  it("is a switch on each pack that Frosty finished here, saying what it replaces", () => {
    const [night, , editor] = SAMPLE_MODS.packs;
    expect(canPlayPack(night!)).toBe(true);
    expect(canPlayPack(editor!)).toBe(false);
    expect(playNote(night!, null)).toBe("No pack selected.");
    expect(playNote(night!, "Night Drive")).toBe("Turn off to play without mods.");
    expect(playNote(night!, "Testing")).toBe("Replaces Testing when selected.");
  });

  it("warns when the picked pack would be refused or plays older mods", () => {
    expect(playProblem(SAMPLE_MODS, null)).toBeNull();
    expect(playProblem(SAMPLE_MODS, "Night Drive")).toBeNull();
    expect(playProblem(SAMPLE_MODS, "Testing")).toMatch(/Play uses the last build/);
    expect(playProblem(SAMPLE_MODS, "Editor")).toMatch(/Editor.*another game folder/);
    expect(playProblem(SAMPLE_MODS, "Gone")).toMatch(/Cannot find "Gone"/);
  });
});

describe("the hub's active mods", () => {
  it("are the picked pack's built mods, in load order", () => {
    const active = activeMods(SAMPLE_MODS, "Night Drive")!;
    expect(active.pack?.name).toBe("Night Drive");
    expect(active.mods.map((m) => m.title)).toEqual([
      "Neon Nights Lighting",
      "Wet Road Reflections",
      "Clean HUD",
    ]);
    expect(active.more).toBe(0);
    // Built in but switched off since still plays; not built yet does not.
    expect(activeMods(SAMPLE_MODS, "Testing")!.mods.map((m) => m.file)).toEqual([
      "neon_nights.fbmod",
      "garage_lights.fbmod",
    ]);
  });

  it("are none without a playable pick, and absent without packs", () => {
    expect(activeMods(SAMPLE_MODS, null)).toEqual({ pack: null, mods: [], more: 0 });
    expect(activeMods(SAMPLE_MODS, "Editor")!.pack).toBeNull();
    expect(activeMods({ ...SAMPLE_MODS, packs: [] }, null)).toBeNull();
  });

  it("show five pictures and count the rest", () => {
    const many = structuredClone(SAMPLE_MODS);
    many.packs[0]!.mods = Array.from({ length: 8 }, (_, i) => ({
      file: `m${i}.fbmod`,
      name: `Mod ${i}`,
      version: null,
      category: null,
      link: null,
      built: true,
      enabled: true,
    }));
    const active = activeMods(many, "Night Drive")!;
    expect(active.mods).toHaveLength(5);
    expect(active.more).toBe(3);
  });
});

describe("a pack without mods", () => {
  it("distinguishes an empty build from an unknown count and labels Frosty settings separately", () => {
    const report = structuredClone(SAMPLE_MODS);
    const pack = report.packs[0]!;
    pack.mods = [];
    expect(builtModCount(pack)).toBe("0 mods");
    pack.list = "unreadable";
    expect(builtModCount(pack)).toBe("Mod count unavailable");
    pack.mods = [{ ...SAMPLE_MODS.packs[0]!.mods[0]!, built: false, enabled: true }];
    expect(modRows(report, "pack:Night Drive")[0]?.status).toBe("Enabled in Frosty");
    expect(activeMods(EMPTY, "Missing")).not.toBeNull();
  });

  it("says why: Frosty Editor, an unfinished build, a damaged list, or none switched on", () => {
    const [ready, , editor] = SAMPLE_MODS.packs;
    expect(emptyPackNote(editor!)).toMatch(/No mod list found/);
    expect(emptyPackNote({ ...editor!, name: "Night" })).toMatch(/No mod list found/);
    expect(emptyPackNote({ ...ready!, list: "unreadable" })).toMatch(/Cannot read/);
    expect(emptyPackNote({ ...ready!, mods: [] })).toMatch(/Built with no mods/);
  });
});
