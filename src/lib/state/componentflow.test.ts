import { describe, expect, it } from "vitest";
import type { ComponentRelease, Gate } from "$lib/games/module";
import {
  fraction,
  notesLine,
  progressText,
  runUpdate,
  type ComponentState,
  type UpdateSteps,
} from "./componentflow";

const RELEASE: ComponentRelease = {
  tag: "v0.5.1",
  title: "Racer server v0.5.1",
  notes: "## Fixed\n\n- **Rivals stay on the road.**",
  url: "https://github.com/someone/racer-server/releases/tag/v0.5.1",
  published_utc: null,
};

/** An update whose every step works, recording what was called and shown. */
function update(patch: Partial<UpdateSteps> = {}) {
  const calls: string[] = [];
  const shown: ComponentState[] = [];
  const steps: UpdateSteps = {
    release: RELEASE,
    from: "v0.5.0",
    downloaded: false,
    download: async (onProgress) => {
      calls.push("download");
      onProgress(4, 10);
      onProgress(10, 10);
    },
    prepare: async () => {
      calls.push("prepare");
      return { allowed: true };
    },
    backup: async (from, to) => {
      calls.push(`backup ${from} ${to}`);
    },
    activate: async () => {
      calls.push("activate");
    },
    settle: async () => {
      calls.push("settle");
      return null;
    },
    revert: async () => {
      calls.push("revert");
    },
    report: (state) => shown.push(state),
    ...patch,
  };
  return { steps, calls, shown };
}

const failing = (message: string) => async () => {
  throw new Error(message);
};

describe("a component's own update", () => {
  // Spec: GUI-CMP-008 (partly: the saves are copied before the switch)
  it("downloads, makes sure nothing plays, copies the saves, switches and settles, in that order", async () => {
    const { steps, calls, shown } = update();
    const end = await runUpdate(steps);
    expect(calls).toEqual(["download", "prepare", "backup v0.5.0 v0.5.1", "activate", "settle"]);
    expect(end).toMatchObject({ phase: "done", latest: RELEASE, message: null });
    expect(shown.map((s) => s.phase)).toEqual([
      "downloading",
      "downloading",
      "downloading",
      "installing",
      "done",
    ]);
    expect(shown[1]!.progress).toEqual({ downloaded: 4, total: 10 });
    expect(shown.at(-1)).toBe(end);
  });

  // Spec: GUI-CMP-008 (partly: nothing copied for the first release)
  it("installs the first release with no saves to copy, and says when it is missing", async () => {
    const { steps, calls, shown } = update({ from: null });
    const end = await runUpdate(steps);
    expect(calls).toEqual(["download", "prepare", "activate", "settle"]);
    expect(shown[0]).toMatchObject({ phase: "downloading", missing: true });
    expect(end).toMatchObject({ phase: "done", missing: false });
    const broken = update({ from: null, settle: async () => "It does not start." });
    const failed = await runUpdate(broken.steps);
    expect(failed.message).toContain("Nothing is installed.");
    expect(failed.missing).toBe(true);
  });

  // Spec: GUI-CMP-007
  it("waits with its download kept while a game runs, and does not download again", async () => {
    const closed: Gate = { allowed: false, reason: "in-game", message: "A game is running." };
    const first = update({ prepare: async () => closed });
    const waiting = await runUpdate(first.steps);
    expect(waiting).toMatchObject({
      phase: "waiting",
      message: "A game is running.",
      downloaded: true,
    });
    expect(first.calls).toEqual(["download"]);

    const again = update({ downloaded: waiting.downloaded });
    expect((await runUpdate(again.steps)).phase).toBe("done");
    expect(again.calls).toEqual(["prepare", "backup v0.5.0 v0.5.1", "activate", "settle"]);
    // A gate that cannot be asked is a closed one.
    const unasked = await runUpdate(update({ prepare: failing("no answer") }).steps);
    expect(unasked).toMatchObject({ phase: "waiting", downloaded: true });
    expect(unasked.message).toContain("no answer");
  });

  it("stops at a download that fails, with nothing replaced", async () => {
    const { steps, calls } = update({ download: failing("not signed with this component's key") });
    const end = await runUpdate(steps);
    expect(end).toMatchObject({ phase: "error", downloaded: false });
    expect(end.message).toBe(
      "v0.5.1 could not be downloaded: not signed with this component's key",
    );
    expect(calls).toEqual([]);
  });

  it("does not switch when the saves cannot be copied, and starts again what it stopped", async () => {
    const { steps, calls } = update({ backup: failing("disk full") });
    const end = await runUpdate(steps);
    expect(end).toMatchObject({ phase: "error", downloaded: true });
    expect(end.message).toContain("Your saves could not be copied");
    expect(calls).toEqual(["download", "prepare", "settle"]);
  });

  it("says so when the switch is refused", async () => {
    const { steps, calls } = update({ activate: failing("A session is running.") });
    const end = await runUpdate(steps);
    expect(end.message).toBe("v0.5.1 was not installed: A session is running.");
    expect(calls).toEqual(["download", "prepare", "backup v0.5.0 v0.5.1", "settle"]);
  });

  // Spec: GUI-CMP-009 (partly: the one before is in use again)
  it("goes back to the version that worked when the new one does not start", async () => {
    let settled = 0;
    const { steps, calls } = update({
      settle: async () => {
        calls.push("settle");
        settled += 1;
        return settled === 1 ? "it exits at once" : null;
      },
    });
    const end = await runUpdate(steps);
    expect(calls).toEqual([
      "download",
      "prepare",
      "backup v0.5.0 v0.5.1",
      "activate",
      "settle",
      "revert",
      "settle",
    ]);
    expect(end).toMatchObject({ phase: "error" });
    expect(end.message).toBe(
      "v0.5.1 did not start (it exits at once). The version from before is in use again.",
    );
    // When going back does not help, that is said too.
    const stuck = await runUpdate(update({ settle: async () => "still broken" }).steps);
    expect(stuck.message).toContain("Going back did not help either: still broken");
    const noWayBack = await runUpdate(
      update({ settle: async () => "broken", revert: failing("locked") }).steps,
    );
    expect(noWayBack.message).toContain("Going back failed: locked");
  });
});

describe("progress in words and as a bar", () => {
  it("shows megabytes of the size, or only what has arrived", () => {
    expect(progressText({ downloaded: 3 * 1_048_576, total: 11 * 1_048_576 })).toBe(
      "3.0 of 11.0 MB",
    );
    expect(progressText({ downloaded: 1_572_864, total: null })).toBe("1.5 MB");
    expect(progressText(null)).toBe("");
  });

  it("fills the bar by the share that has arrived, or says the size is not known", () => {
    expect(fraction({ downloaded: 25, total: 100 })).toBe(0.25);
    expect(fraction({ downloaded: 150, total: 100 })).toBe(1);
    expect(fraction({ downloaded: 5, total: null })).toBeNull();
    expect(fraction({ downloaded: 5, total: 0 })).toBeNull();
    expect(fraction(null)).toBeNull();
  });

  it("puts a release's notes in one plain line", () => {
    expect(notesLine(RELEASE.notes)).toBe("Fixed");
    expect(notesLine("\n\n- **Rivals** stay on the `road`.\nMore.")).toBe(
      "Rivals stay on the road.",
    );
    expect(notesLine("")).toBe("");
    expect(notesLine("x".repeat(400))).toHaveLength(160);
  });
});
