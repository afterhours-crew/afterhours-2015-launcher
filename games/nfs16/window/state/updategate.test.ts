import { describe, expect, it } from "vitest";
import type { Activity } from "../api/types";
import { installGate } from "./updategate";

function activity(partial: Partial<Activity>): Activity {
  return {
    cli: { kind: "ok", state: "none" },
    recorded: { kind: "none" },
    window_session: false,
    ...partial,
  };
}

describe("the install gate", () => {
  it("allows installing when the server reports no live session", () => {
    for (const state of ["none", "finished", "failed", "interrupted"]) {
      expect(installGate(activity({ cli: { kind: "ok", state } }))).toEqual({ allowed: true });
    }
  });

  it("waits while the server reports a live session, even one this window did not start", () => {
    for (const state of ["preparing", "starting", "activation", "ready", "stopping"]) {
      const gate = installGate(activity({ cli: { kind: "ok", state } }));
      expect(gate).toMatchObject({ allowed: false, reason: "live-session" });
      expect(!gate.allowed && gate.message).toContain(state);
    }
  });

  it("waits while this window's own session runs", () => {
    expect(installGate(activity({ window_session: true }))).toMatchObject({
      allowed: false,
      reason: "window-session",
    });
  });

  it("falls back to the records, failing closed, when the server cannot answer", () => {
    const cli = { kind: "error" as const, message: "The server did not answer within 10 seconds." };
    const live = (lock_held: boolean | null) =>
      activity({
        cli,
        recorded: {
          kind: "session",
          id: "a".repeat(32),
          state: "ready",
          message: "m",
          utc: "2026-10-19T12:00:00Z",
          lock_held,
        },
      });
    expect(installGate(live(true))).toMatchObject({ allowed: false, reason: "unverified-session" });
    expect(installGate(live(null))).toMatchObject({ allowed: false, reason: "unverified-session" });
    // Nobody holds the lock: the supervisor is gone, as `status` would say.
    expect(installGate(live(false))).toEqual({ allowed: true });
    expect(installGate(activity({ cli, recorded: { kind: "none" } }))).toEqual({ allowed: true });
    expect(
      installGate(
        activity({
          cli,
          recorded: {
            kind: "session",
            id: "a".repeat(32),
            state: "finished",
            message: "m",
            utc: "u",
            lock_held: null,
          },
        }),
      ),
    ).toEqual({ allowed: true });
  });
});
