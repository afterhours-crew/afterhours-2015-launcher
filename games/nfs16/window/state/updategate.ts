// Whether a launcher update may replace this game's server now. Never while
// a session runs: the supervisor outlives the window, so the server is asked
// (`status --json`) and, when it cannot answer, the data directory's records
// decide, failing closed.

import type { Activity } from "../api/types";

const LIVE = new Set(["preparing", "starting", "activation", "ready", "stopping"]);

export type Gate =
  | { allowed: true }
  | {
      allowed: false;
      reason: "window-session" | "live-session" | "unverified-session";
      message: string;
    };

/** Whether an update may install now. */
export function installGate(activity: Activity): Gate {
  if (activity.window_session) {
    return {
      allowed: false,
      reason: "window-session",
      message:
        "The update waits: a session you started here is still running. It installs once you stop playing.",
    };
  }
  if (activity.cli.kind === "ok") {
    if (LIVE.has(activity.cli.state)) {
      return {
        allowed: false,
        reason: "live-session",
        message: `The update waits: a session is running (${activity.cli.state}), and installing would replace the server under your game. It installs once the session ends.`,
      };
    }
    return { allowed: true };
  }
  const recorded = activity.recorded;
  if (recorded.kind === "session" && LIVE.has(recorded.state) && recorded.lock_held !== false) {
    return {
      allowed: false,
      reason: "unverified-session",
      message: `The update waits: the server could not be asked (${activity.cli.message}) and the last session is recorded as ${recorded.state}. Stop that session, or make sure no Afterhours window or process is left, then try again.`,
    };
  }
  return { allowed: true };
}
