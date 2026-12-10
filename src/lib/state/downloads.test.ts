import { describe, expect, it } from "vitest";
import {
  allQuiet,
  componentRows,
  downloadSections,
  launcherRow,
  releasePage,
  somethingWaits,
  type LauncherState,
} from "./downloads";
import type { Offer, ServerChange } from "./updates";

/** A made-up game and its server: Downloads knows no real one. */
const SERVER = {
  id: "server",
  name: "Server",
  repository: "someone/racer-server",
  publicKey: null,
};
const RACER = { id: "racer", name: "Racer" };

const offer = (changes: ServerChange[]): Offer => ({
  kind: "offer",
  serverChanges: changes.length > 0,
  changes,
  skipped: false,
});
const NEWER_SERVER = offer([{ game: "racer", name: "Racer", from: "v0.5.0", to: "v0.5.1" }]);

function launcher(patch: Partial<LauncherState> = {}): LauncherState {
  return {
    version: "0.5.0",
    phase: "idle",
    candidate: null,
    offer: null,
    canInstall: true,
    message: null,
    progress: null,
    checkedAt: null,
    ...patch,
  };
}
const candidate = { version: "0.6.0", notes: "", date: null, servers: {} };

describe("the launcher's row", () => {
  it("shows the version and offers a check when nothing is known or it is up to date", () => {
    expect(launcherRow(launcher())).toMatchObject({
      label: "Afterhours Launcher",
      value: "0.5.0",
      tone: "plain",
      action: { kind: "check" },
    });
    const current = launcherRow(
      launcher({ phase: "current", checkedAt: new Date(2026, 11, 10, 14, 2) }),
    );
    expect(current.value).toBe("0.5.0 · Up to date");
    expect(current.detail).toMatch(/^Press to check for a newer version\. Last checked /);
    // The browser preview has no version.
    expect(launcherRow(launcher({ version: null })).value).toBe("This build");
  });

  it("offers an update that is there: installing it, or its download page for a no-install copy", () => {
    const available = launcher({ phase: "available", candidate, offer: offer([]) });
    expect(launcherRow(available)).toMatchObject({
      value: "0.5.0 → 0.6.0",
      tone: "update",
      action: { kind: "install" },
    });
    expect(launcherRow(available).detail).toMatch(/never installs while you're playing/);
    const portable = launcherRow({ ...available, canInstall: false });
    expect(portable.action).toEqual({ kind: "download" });
    expect(portable.detail).toMatch(/download page/);
  });

  it("says what is under way and offers nothing meanwhile", () => {
    expect(launcherRow(launcher({ phase: "checking" }))).toMatchObject({
      value: "Checking…",
      tone: "busy",
      action: null,
    });
    const downloading = launcher({
      phase: "downloading",
      candidate,
      progress: { downloaded: 3 * 1_048_576, total: 11 * 1_048_576 },
    });
    expect(launcherRow(downloading).value).toBe("Downloading · 3.0 of 11.0 MB");
    expect(
      launcherRow({ ...downloading, progress: { downloaded: 1_048_576, total: null } }).value,
    ).toBe("Downloading · 1.0 MB");
    expect(launcherRow({ ...downloading, progress: null }).value).toBe("Downloading");
    expect(launcherRow(launcher({ phase: "installing" }))).toMatchObject({
      value: "Installing…",
      tone: "busy",
      action: null,
    });
  });

  it("says why an update waits, was not offered or failed, with what a press does", () => {
    const waiting = launcherRow(
      launcher({ phase: "waiting", candidate, offer: offer([]), message: "A session is running." }),
    );
    expect(waiting).toMatchObject({
      value: "0.6.0 waits",
      detail: "A session is running.",
      tone: "update",
      action: { kind: "install" },
    });
    expect(launcherRow(launcher({ phase: "refused", message: "Older server." }))).toMatchObject({
      value: "Not offered",
      detail: "Older server.",
      tone: "warn",
      action: { kind: "check" },
    });
    const checkFailed = launcherRow(launcher({ phase: "error", message: "Offline." }));
    expect(checkFailed).toMatchObject({
      value: "Check failed",
      tone: "warn",
      action: { kind: "check" },
    });
    expect(checkFailed.detail).toBe("Offline. Press to try again.");
    // A failed install is tried again, not checked again.
    expect(
      launcherRow(launcher({ phase: "error", candidate, offer: offer([]), message: "No room." })),
    ).toMatchObject({ value: "0.6.0 did not install", action: { kind: "install" } });
  });
});

describe("a game's components", () => {
  const rows = (patch: Partial<Parameters<typeof componentRows>[0]> = {}) =>
    componentRows({
      game: RACER,
      sources: [SERVER],
      versions: { server: "v0.5.0" },
      offer: null,
      candidateVersion: null,
      ...patch,
    });

  it("show the version in use, where it comes from, and open its release page", () => {
    expect(rows()).toEqual([
      {
        id: "racer:server",
        label: "Server",
        value: "v0.5.0",
        detail: "From github.com/someone/racer-server. It updates with the launcher.",
        tone: "plain",
        action: {
          kind: "open",
          url: "https://github.com/someone/racer-server/releases/tag/v0.5.0",
        },
      },
    ]);
    expect(rows({ versions: {} })[0]).toMatchObject({ value: "Not known", tone: "plain" });
  });

  it("show what the launcher update on offer brings for the game's server", () => {
    const [row] = rows({ offer: NEWER_SERVER, candidateVersion: "0.6.0" });
    expect(row).toMatchObject({ value: "v0.5.0 → v0.5.1", tone: "update" });
    expect(row!.detail).toBe(
      "Comes with launcher 0.6.0; your saves are copied first. From github.com/someone/racer-server.",
    );
    // Another game's change is not this game's, nor a server's change another component's.
    expect(rows({ game: { id: "kart" }, offer: NEWER_SERVER })[0]!.tone).toBe("plain");
    const maps = { ...SERVER, id: "maps", name: "Maps" };
    expect(rows({ sources: [maps], versions: {}, offer: NEWER_SERVER })[0]!.tone).toBe("plain");
  });

  it("say that a component with a key will update on its own", () => {
    const [row] = rows({ sources: [{ ...SERVER, publicKey: "a".repeat(56) }] });
    expect(row!.detail).toBe(
      "From github.com/someone/racer-server. Updates of its own, signed by its publisher: coming in a future update. Until then it updates with the launcher.",
    );
  });

  it("link a release by its tag only when the version is one", () => {
    const releases = "https://github.com/someone/racer-server/releases";
    expect(releasePage("someone/racer-server", "v1.2.3-rc.1")).toBe(`${releases}/tag/v1.2.3-rc.1`);
    for (const other of [null, "sample", "1.2.3", "v1.2.3/../x", "v1 2"]) {
      expect(releasePage("someone/racer-server", other)).toBe(releases);
    }
  });
});

describe("Downloads", () => {
  const games: Parameters<typeof downloadSections>[0]["games"] = [
    { ...RACER, sources: [SERVER], versions: { server: "v0.5.0" } },
    { id: "kart", name: "Kart", sources: [], versions: {} },
  ];

  it("lists the launcher first, then each game that has components", () => {
    const sections = downloadSections({ launcher: launcher(), games });
    expect(sections.map((s) => [s.title, s.rows.map((r) => r.label)])).toEqual([
      ["Launcher", ["Afterhours Launcher"]],
      ["Racer", ["Server"]],
    ]);
    expect(downloadSections({ launcher: launcher(), games: [] })).toHaveLength(1);
  });

  it("marks the top row's icon only while something waits or is under way", () => {
    const quiet = downloadSections({ launcher: launcher({ phase: "current" }), games });
    expect(somethingWaits(quiet)).toBe(false);
    const available = downloadSections({
      launcher: launcher({ phase: "available", candidate, offer: NEWER_SERVER }),
      games,
    });
    expect(somethingWaits(available)).toBe(true);
    // The update's server change shows on the game's own row too.
    expect(available[1]!.rows[0]!.value).toBe("v0.5.0 → v0.5.1");
    expect(
      somethingWaits(downloadSections({ launcher: launcher({ phase: "checking" }), games })),
    ).toBe(true);
    // A problem is said in the panel, not by the dot.
    const refused = downloadSections({ launcher: launcher({ phase: "refused" }), games });
    expect(somethingWaits(refused)).toBe(false);
    // "Nothing waits" is said only when nothing waits and nothing is wrong.
    expect(allQuiet(quiet)).toBe(true);
    expect(allQuiet(refused)).toBe(false);
    expect(allQuiet(available)).toBe(false);
  });
});
