import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { record } from "$lib/state/diagnostics";
import { LaunchAttempt } from "./attempt";
import { sampleHosting } from "./sample";
vi.mock("$lib/state/diagnostics", () => ({ record: vi.fn() }));
describe("launch diagnostics", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => vi.useRealTimers());
  it("reports a pack mismatch only after a game is observed in the reused session", () => {
    const host = sampleHosting(false);
    const attempt = new LaunchAttempt(host.id, true, {
      stage: "play",
      requestedProfile: "Remastered",
      effectiveProfile: "UNITE",
      profileKnown: true,
    });
    attempt.status({ ...host, id: "another", game_running: true });
    attempt.status({ ...host, game_running: false });
    expect(record).not.toHaveBeenCalledWith("launch.failed", expect.anything());
    attempt.status({ ...host, game_running: true, game_pid: 332 });
    expect(record).toHaveBeenCalledWith(
      "game.observed",
      expect.objectContaining({ pid: 332, session: host.id, attempt: attempt.id }),
    );
    expect(record).toHaveBeenCalledWith(
      "launch.failed",
      expect.objectContaining({ stage: "pack selection", attempt: attempt.id }),
    );
  });
  it("ignores the old server shutting down on restart and records one timeout", () => {
    const host = sampleHosting(false);
    const attempt = new LaunchAttempt(host.id, false, { stage: "restart" });
    attempt.status({ ...host, state: "finished" });
    expect(attempt.done).toBe(false);
    vi.advanceTimersByTime(180_000);
    expect(record).toHaveBeenCalledWith(
      "launch.failed",
      expect.objectContaining({ stage: "observe game", elapsedMs: 120_000 }),
    );
    expect(attempt.done).toBe(true);
  });
  it("compares the profile the child actually received when its reply follows the first status", () => {
    const host = sampleHosting(false);
    const attempt = new LaunchAttempt(undefined, false, {
      requestedProfile: "(none)",
      profileKnown: false,
    });
    attempt.status({ ...host, game_running: true });
    attempt.applied(null);
    expect(record).toHaveBeenCalledWith(
      "launch.failed",
      expect.objectContaining({ phase: "failed", attempt: attempt.id }),
    );
  });
  it("ignores a game process already running when Play was requested", () => {
    const host = sampleHosting(false);
    const attempt = new LaunchAttempt(host.id, true, {}, 12);
    attempt.status({ ...host, game_running: true, game_pid: 12 });
    expect(record).not.toHaveBeenCalledWith("game.observed", expect.anything());
    attempt.status({ ...host, game_running: true, game_pid: 13 });
    expect(record).toHaveBeenCalledWith("game.observed", expect.objectContaining({ pid: 13 }));
  });
  it("does not infer an adopted pack and distinguishes normal exit from a crash", () => {
    const host = sampleHosting(false);
    const attempt = new LaunchAttempt(host.id, true, {
      requestedProfile: "Remastered",
      profileKnown: false,
    });
    attempt.status({ ...host, game_running: true });
    attempt.status({ ...host, game_running: false });
    expect(record).toHaveBeenCalledWith(
      "game.ended",
      expect.objectContaining({ attempt: attempt.id }),
    );
    expect(record).not.toHaveBeenCalledWith("launch.failed", expect.anything());
  });
});
