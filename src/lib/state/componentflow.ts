// A component's own update, step by step, as a pure function over what the
// game provides (GameModule.components and GameModule.updates): download
// and check the release, make sure nothing is being played, copy the saves,
// switch to it, and take it into use; if it does not work, go back. The
// store (components.svelte.ts) runs this and shows where it is.
//
// - Nothing is replaced while a game runs: `prepare` says so, and the update
//   waits with its download kept.
// - The saves are copied before the component changes.
// - A release that does not work after the switch is left again, and the
//   one that worked is in use as before.

import type { ComponentRelease, Gate } from "$lib/games/module";

/** Where a component's update is. */
export type ComponentPhase =
  "idle" | "checking" | "available" | "downloading" | "installing" | "waiting" | "done" | "error";

export interface ComponentState {
  phase: ComponentPhase;
  /** The release on offer, being fetched, or just installed. */
  latest: ComponentRelease | null;
  /** The archive's bytes so far, and its size when the host says it. */
  progress: { downloaded: number; total: number | null } | null;
  /** Why it waits or what went wrong, in words. */
  message: string | null;
  /** The release is downloaded and checked; only the switch is left. */
  downloaded: boolean;
  /** Nothing is installed yet: the release on offer is the first. */
  missing: boolean;
}

export const IDLE: ComponentState = {
  phase: "idle",
  latest: null,
  progress: null,
  message: null,
  downloaded: false,
  missing: false,
};

function text(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

export interface UpdateSteps {
  /** The release to install, and the version it replaces (`null` for none). */
  release: ComponentRelease;
  from: string | null;
  /** Already downloaded and checked by an earlier try that had to wait. */
  downloaded: boolean;
  download: (onProgress: (downloaded: number, total: number | null) => void) => Promise<void>;
  /** Whether the component may be replaced now; stops what only hosts. */
  prepare: () => Promise<Gate>;
  backup: (from: string, to: string) => Promise<unknown>;
  activate: () => Promise<void>;
  /** Take the component into use; a problem with it, or `null`. */
  settle: () => Promise<string | null>;
  revert: () => Promise<void>;
  /** Where the update is now. */
  report: (state: ComponentState) => void;
}

/** Carry an update out; the state it ends in. */
export async function runUpdate(steps: UpdateSteps): Promise<ComponentState> {
  const { release } = steps;
  const at = (patch: Partial<ComponentState>): ComponentState => {
    const state = { ...IDLE, latest: release, missing: steps.from === null, ...patch };
    steps.report(state);
    return state;
  };

  if (!steps.downloaded) {
    at({ phase: "downloading", progress: { downloaded: 0, total: null } });
    try {
      await steps.download((downloaded, total) =>
        at({ phase: "downloading", progress: { downloaded, total } }),
      );
    } catch (e) {
      return at({ phase: "error", message: `${release.tag} could not be downloaded: ${text(e)}` });
    }
  }

  at({ phase: "installing", downloaded: true });
  let gate: Gate;
  try {
    gate = await steps.prepare();
  } catch (e) {
    gate = {
      allowed: false,
      reason: "unverified-session",
      message: `The update waits: could not check for a running session (${text(e)}).`,
    };
  }
  if (!gate.allowed) {
    return at({ phase: "waiting", message: gate.message, downloaded: true });
  }

  try {
    // Nothing was installed: there is nothing of its to copy saves for.
    if (steps.from !== null) await steps.backup(steps.from, release.tag);
  } catch (e) {
    // What `prepare` stopped starts again; the download is kept.
    await steps.settle().catch(() => null);
    return at({
      phase: "error",
      message: `Your saves could not be copied, so ${release.tag} was not installed: ${text(e)}`,
      downloaded: true,
    });
  }

  try {
    await steps.activate();
  } catch (e) {
    await steps.settle().catch(() => null);
    return at({ phase: "error", message: `${release.tag} was not installed: ${text(e)}` });
  }

  let problem: string | null;
  try {
    problem = await steps.settle();
  } catch (e) {
    problem = text(e);
  }
  if (problem === null) return at({ phase: "done", missing: false });

  // It does not work: back to the one that did.
  let back =
    steps.from === null ? "Nothing is installed." : "The version from before is in use again.";
  try {
    await steps.revert();
    const still = await steps.settle();
    // With nothing before it, there is nothing that worked to go back to.
    if (still !== null && steps.from !== null) back = `Going back did not help either: ${still}`;
  } catch (e) {
    back = `Going back failed: ${text(e)}`;
  }
  return at({ phase: "error", message: `${release.tag} did not start (${problem}). ${back}` });
}

/** Megabytes with one decimal, for progress. */
export function megabytes(bytes: number): string {
  return (bytes / 1_048_576).toFixed(1);
}

/** "3.0 of 11.0 MB", "3.0 MB" without a size, "" with nothing yet. */
export function progressText(
  progress: { downloaded: number; total: number | null } | null,
): string {
  if (!progress) return "";
  return progress.total
    ? `${megabytes(progress.downloaded)} of ${megabytes(progress.total)} MB`
    : `${megabytes(progress.downloaded)} MB`;
}

/** How full a progress bar is, 0 to 1; `null` when the size is not known. */
export function fraction(
  progress: { downloaded: number; total: number | null } | null,
): number | null {
  if (!progress?.total) return null;
  return Math.max(0, Math.min(1, progress.downloaded / progress.total));
}

/** A release's notes in a line: their first sentence-like line, no Markdown marks. */
export function notesLine(notes: string): string {
  return (
    notes
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/^[#*\->\s]+/, "")
          .replace(/[*_`]/g, "")
          .trim(),
      )
      .find((line) => line.length > 0) ?? ""
  ).slice(0, 160);
}
