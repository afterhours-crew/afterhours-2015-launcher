import { DiagnosticOperation } from "$lib/state/operation";
import { ID } from "../nav";
import type { DiagnosticFields, DiagnosticPhase } from "$lib/state/diagnostics";
import type { Status } from "../api/types";

// A successful Play reply only acknowledges the command. The supervisor reports the game PID.
export class LaunchAttempt {
  private readonly operation: DiagnosticOperation;
  get id() {
    return this.operation.id;
  }
  private timer: ReturnType<typeof setTimeout>;
  private session: string | undefined;
  private observed = false;
  private requested?: string;
  private mismatch: boolean;
  private state = "";
  done = false;
  constructor(
    private previous: string | undefined,
    private reuse: boolean,
    fields: DiagnosticFields,
    private existingPid?: number | null,
  ) {
    this.requested = fields.requestedProfile;
    this.mismatch =
      fields.profileKnown === true && fields.requestedProfile !== fields.effectiveProfile;
    this.session = reuse ? previous : undefined;
    this.operation = new DiagnosticOperation("launch", ID, { ...fields, session: this.session });
    this.timer = setTimeout(
      () => this.fail("observe game", "No game process reported within 120 seconds"),
      120_000,
    );
  }
  event(event: string, fields: DiagnosticFields = {}, phase?: DiagnosticPhase) {
    if (this.done) return;
    void this.operation.event(event, { session: this.session, ...fields }, phase);
  }
  matches(attempt?: string, session?: string) {
    return (
      attempt === this.id || (session !== undefined && session !== null && session === this.session)
    );
  }
  applied(profile: string | null) {
    this.mismatch = this.requested !== (profile ?? undefined);
    this.event("launch.profile", { effectiveProfile: profile ?? undefined, profileKnown: true });
    if (this.observed && this.mismatch)
      this.fail("pack selection", "Session pack differs from selected pack");
  }
  fail(stage: string, reason: string, exitCode?: number) {
    if (this.done) return;
    this.event("launch.failed", { stage, reason, exitCode }, "failed");
    this.finish();
  }
  finish() {
    this.done = true;
    clearTimeout(this.timer);
  }
  status(next: Status | null) {
    if (
      !next ||
      this.done ||
      (!this.reuse && next.id === this.previous) ||
      (this.session && next.id !== this.session)
    )
      return;
    this.session = next.id;
    if (next.state !== this.state) {
      this.state = next.state;
      this.event("session.state", { stage: next.state });
    }
    // A Play click while the game is already open can receive another status for the old PID.
    if (!next.game_running) this.existingPid = undefined;
    const sameProcess =
      this.existingPid !== undefined &&
      (this.existingPid === null || next.game_pid == null || next.game_pid === this.existingPid);
    if (next.game_running && !sameProcess && !this.observed) {
      this.observed = true;
      clearTimeout(this.timer);
      this.event("game.observed", { pid: next.game_pid ?? undefined }, "observed");
      if (this.mismatch) this.fail("pack selection", "Session pack differs from selected pack");
    }
    if (next.state === "failed" || next.state === "interrupted") this.fail("session", next.state);
    else if (this.observed && !next.game_running) {
      this.event("game.ended", {}, "finished");
      this.finish();
    } else if (next.state === "finished" && !this.observed)
      this.fail("observe game", "Session ended before a game process was reported");
  }
}
