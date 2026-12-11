import { record, type DiagnosticFields, type DiagnosticPhase } from "./diagnostics";

/** Correlate native and window evidence for one user or background action. */
export class DiagnosticOperation {
  readonly id = crypto.randomUUID();
  private readonly started = performance.now();

  constructor(
    private readonly operation: string,
    private readonly game?: string,
    context: DiagnosticFields = {},
  ) {
    void this.event(operation + ".request", context, "requested");
  }

  event(event: string, fields: DiagnosticFields = {}, phase?: DiagnosticPhase) {
    return record(event, {
      ...fields,
      operation: this.operation,
      game: this.game,
      attempt: this.id,
      elapsedMs: Math.round(performance.now() - this.started),
      phase,
    });
  }
}
