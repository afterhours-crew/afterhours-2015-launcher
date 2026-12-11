import Ajv from "ajv";
import { afterEach, expect, it, vi } from "vitest";
import schema from "../../../docs/diagnostic-event-v1.schema.json";
import { diagnosticReport, installDiagnostics } from "./diagnostics";
import { DiagnosticOperation } from "./operation";

const invoke = vi.hoisted(() => vi.fn(async (_command: string, _args: unknown) => undefined));
vi.mock("$lib/api/tauri", () => ({ inTauri: true, invoke }));
afterEach(() => {
  vi.unstubAllGlobals();
  invoke.mockClear();
});

it("flushes a game-independent operation before a scoped report is read", async () => {
  const operation = new DiagnosticOperation("backup", "another-game");
  void operation.event("backup.failed", { stage: "write" }, "failed");
  await diagnosticReport("backup", "another-game");
  const calls = invoke.mock.calls;
  expect(calls.map(([command]) => command)).toEqual([
    "diagnostic_event",
    "diagnostic_event",
    "diagnostic_report",
  ]);
  const validate = new Ajv().compile(schema);
  for (const [, args] of calls.slice(0, 2)) {
    const { event, fields } = args as { event: string; fields: object };
    const entry = JSON.parse(
      JSON.stringify({
        schema: 1,
        utc: "1970-01-01T00:00:00Z",
        at_ms: 0,
        build: "1.0",
        run: "100-2",
        event,
        ...fields,
      }),
    );
    expect(validate(entry), JSON.stringify(validate.errors)).toBe(true);
    expect(entry).toMatchObject({
      operation: "backup",
      attempt: operation.id,
      game: "another-game",
    });
  }
  expect(calls[2]?.[1]).toEqual({ operation: "backup", game: "another-game" });
});

it("records the screen and bundled frame without copying a rejected promise's message or URL", async () => {
  const window = new EventTarget();
  vi.stubGlobal("window", window);
  installDiagnostics(() => "settings/updates");
  const error = new TypeError("private-message");
  error.stack =
    "TypeError: private-message\n at f (https://private-host/assets/index-test.js:42:3)";
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: error }));
  await diagnosticReport();
  expect(invoke).toHaveBeenCalledWith("diagnostic_event", {
    event: "ui.rejection",
    fields: { screen: "settings/updates", reason: "TypeError", location: "index-test.js:42" },
  });
  expect(JSON.stringify(invoke.mock.calls)).not.toContain("private");
});
