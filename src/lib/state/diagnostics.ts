import { inTauri, invoke } from "$lib/api/tauri";

export type DiagnosticPhase =
  | "requested"
  | "accepted"
  | "observed"
  | "handoff"
  | "finished"
  | "failed"
  | "cancelled"
  | "interrupted";
export interface DiagnosticFields {
  game?: string;
  originRun?: string;
  operation?: string;
  phase?: DiagnosticPhase;
  fromVersion?: string;
  toVersion?: string;
  attempt?: string;
  session?: string;
  stage?: string;
  reason?: string;
  server?: string;
  serverVersion?: string;
  requestedProfile?: string;
  effectiveProfile?: string;
  profileKnown?: boolean;
  elapsedMs?: number;
  exitCode?: number;
  retries?: number;
  pid?: number;
  screen?: string;
  location?: string;
}

// Serialize writes so a refusal and a subsequent copy retain their order.
let pending = Promise.resolve();
export function record(event: string, fields: DiagnosticFields = {}) {
  if (!inTauri) return Promise.resolve();
  pending = pending.then(() => invoke<void>("diagnostic_event", { event, fields })).catch(() => {});
  return pending;
}
export async function diagnosticReport(operation?: string, game?: string) {
  await pending;
  return invoke<string | null>("diagnostic_report", { operation, game });
}

export function installDiagnostics(screen: () => string) {
  if (!inTauri) return;
  const report = (event: string, error: unknown, source?: string, line?: number) => {
    const reason =
      error instanceof Error &&
      ["TypeError", "RangeError", "ReferenceError", "SyntaxError"].includes(error.name)
        ? error.name
        : "Error";
    // Only keep the bundled JavaScript filename and line, including for rejected promises.
    const frame =
      error instanceof Error ? /\/([\w.-]+\.js):(\d+):\d+/.exec(error.stack ?? "") : null;
    source ??= frame?.[1];
    line ??= frame ? Number(frame[2]) : undefined;
    const file = source?.split(/[?#]/)[0]?.split("/").pop();
    void record(event, {
      screen: screen(),
      reason,
      location: file && /^[\w.-]+\.js$/.test(file) ? `${file}:${line || 0}` : undefined,
    });
  };
  window.addEventListener("error", (e) => report("ui.error", e.error, e.filename, e.lineno));
  window.addEventListener("unhandledrejection", (e) => report("ui.rejection", e.reason));
  window.addEventListener("hashchange", () => void record("ui.screen", { screen: screen() }));
  void record("ui.ready", { screen: screen() });
}
