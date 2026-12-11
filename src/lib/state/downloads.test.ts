import { describe, expect, it } from "vitest";
import {
  allQuiet,
  componentRows,
  downloadSections,
  launcherRow,
  releasesHost,
  somethingWaits,
  type LauncherState,
} from "./downloads";
import { IDLE, type ComponentState } from "./componentflow";
import type { Offer, ServerChange } from "./updates";

/** A made-up game and its server: Downloads knows no real one. */
const SERVER = {
  id: "server",
  name: "Server",
  releases: "https://example.org/racer/releases/latest",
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
    expect(launcherRow(downloading).progress).toBeCloseTo(3 / 11);
    expect(launcherRow({ ...downloading, progress: null }).progress).toBe("unknown");
    expect(launcherRow(launcher()).progress).toBeNull();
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

  it("show the version in use and where it comes from, and look again on a press", () => {
    expect(rows()).toEqual([
      {
        id: "racer:server",
        label: "Server",
        value: "v0.5.0",
        detail: "From example.org. It updates with the launcher.",
        tone: "plain",
        action: { kind: "check" },
        progress: null,
      },
    ]);
    expect(rows({ versions: {} })[0]).toMatchObject({ value: "Not installed", tone: "plain" });
  });

  it("show what the launcher update on offer brings for the game's server", () => {
    const [row] = rows({ offer: NEWER_SERVER, candidateVersion: "0.6.0" });
    expect(row).toMatchObject({ value: "v0.5.0 → v0.5.1", tone: "update" });
    expect(row!.detail).toBe(
      "Comes with launcher 0.6.0; your saves are copied first. From example.org.",
    );
    // Another game's change is not this game's, nor a server's change another component's.
    expect(rows({ game: { id: "kart" }, offer: NEWER_SERVER })[0]!.tone).toBe("plain");
    const maps = { ...SERVER, id: "maps", name: "Maps" };
    expect(rows({ sources: [maps], versions: {}, offer: NEWER_SERVER })[0]!.tone).toBe("plain");
  });

  it("say that a component with a key updates on its own as well", () => {
    const [row] = rows({ sources: [{ ...SERVER, publicKey: "a".repeat(56) }] });
    expect(row!.detail).toBe(
      "From example.org. It updates on its own, signed by its publisher, and with the launcher.",
    );
  });

  // Spec: GUI-CMP-002 (partly: Downloads; the hub and Settings use the same state)
  it("offer the first release of a component that is not installed", () => {
    const release = { tag: "v0.5.1", title: "", notes: "", url: null, published_utc: null };
    const [row] = rows({
      versions: { server: null },
      updates: { server: { ...IDLE, phase: "available", latest: release, missing: true } },
    });
    expect(row).toMatchObject({
      value: "Not installed → v0.5.1",
      tone: "update",
      action: { kind: "component", game: "racer", component: "server" },
    });
    expect(row!.detail).toContain("Needed to play");
    const [none] = rows({
      versions: { server: null },
      updates: {
        server: { ...IDLE, phase: "error", missing: true, message: "No release of it yet." },
      },
    });
    expect(none).toMatchObject({ value: "Not installed", tone: "warn", action: { kind: "check" } });
  });

  describe("with an update of their own", () => {
    const release = {
      tag: "v0.5.1",
      title: "Racer server v0.5.1",
      notes: "## Fixed\n\n- Rivals stay on the road.",
      url: "https://github.com/someone/racer-server/releases/tag/v0.5.1",
      published_utc: null,
    };
    const own = (patch: Partial<ComponentState>) =>
      rows({ updates: { server: { ...IDLE, latest: release, ...patch } } });
    const start = { kind: "component", game: "racer", component: "server" };

    it("offer it, with a press that downloads and installs and a row for its notes", () => {
      const [row, notes] = own({ phase: "available" });
      expect(row).toMatchObject({ value: "v0.5.0 → v0.5.1", tone: "update", action: start });
      expect(row!.detail).toMatch(
        /^Press to download and install\. It never installs while you're playing/,
      );
      expect(notes).toEqual({
        id: "racer:server:notes",
        label: "What's New in v0.5.1",
        value: "Release notes",
        detail: "Fixed",
        tone: "plain",
        action: { kind: "notes", url: release.url },
        progress: null,
      });
    });

    it("show the download as it runs, with a bar, and nothing to press", () => {
      const [row, ...more] = own({
        phase: "downloading",
        progress: { downloaded: 3 * 1_048_576, total: 12 * 1_048_576 },
      });
      expect(row).toMatchObject({
        value: "Downloading · 3.0 of 12.0 MB",
        tone: "busy",
        action: null,
        progress: 0.25,
      });
      expect(more).toEqual([]);
      const sizeless = own({
        phase: "downloading",
        progress: { downloaded: 1_048_576, total: null },
      });
      expect(sizeless[0]).toMatchObject({ value: "Downloading · 1.0 MB", progress: "unknown" });
      expect(own({ phase: "installing" })[0]).toMatchObject({
        value: "Installing…",
        tone: "busy",
        action: null,
        progress: 1,
      });
    });

    it("say why it waits or what went wrong, and try again on a press", () => {
      const [waiting, notes] = own({ phase: "waiting", message: "A game is running." });
      expect(waiting).toMatchObject({
        value: "v0.5.1 waits",
        detail: "A game is running. Press to try again.",
        tone: "update",
        action: start,
      });
      expect(notes!.label).toBe("What's New in v0.5.1");
      expect(own({ phase: "error", message: "Not signed." })[0]).toMatchObject({
        value: "v0.5.1 did not install",
        detail: "Not signed. Press to try again.",
        tone: "warn",
        action: start,
      });
      // A check that failed has no release to try: the row looks again.
      const [failed] = rows({
        updates: { server: { ...IDLE, phase: "error", message: "Offline." } },
      });
      expect(failed).toMatchObject({ value: "Check failed", tone: "warn" });
      expect(failed!.action).toEqual({ kind: "check" });
      expect(rows({ updates: { server: { ...IDLE, phase: "checking" } } })[0]).toMatchObject({
        value: "Checking…",
        tone: "busy",
        action: null,
      });
    });

    it("say it is done, and come before what a launcher update would bring", () => {
      expect(own({ phase: "done" })[0]).toMatchObject({
        value: "v0.5.1 · Updated",
        tone: "plain",
      });
      // Its own update is the nearer one: the launcher's is not shown over it.
      const [row] = rows({
        updates: { server: { ...IDLE, phase: "available", latest: release } },
        offer: NEWER_SERVER,
        candidateVersion: "0.6.0",
      });
      expect(row).toMatchObject({ action: start });
      // With nothing of its own, the launcher's shows as before.
      expect(rows({ updates: { server: IDLE }, offer: NEWER_SERVER })[0]!.value).toBe(
        "v0.5.0 → v0.5.1",
      );
    });
  });

  it("name the host the releases come from", () => {
    expect(releasesHost("https://api.github.com/repos/a/b/releases/latest")).toBe("api.github.com");
    expect(releasesHost("http://127.0.0.1:8787/racer/releases/latest")).toBe("127.0.0.1:8787");
  });

  it("offer the notes only when the release names a page", () => {
    const [, notes] = rows({
      updates: {
        server: {
          ...IDLE,
          phase: "available",
          latest: { tag: "v0.5.1", title: "", notes: "", url: null, published_utc: null },
        },
      },
    });
    expect(notes).toMatchObject({ label: "What's New in v0.5.1", action: null });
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
    // An update that failed can be tried again, so the icon stays for it.
    const failed = downloadSections({
      launcher: launcher({ phase: "error", candidate, offer: NEWER_SERVER, message: "No room." }),
      games,
    });
    expect(somethingWaits(failed)).toBe(true);
    // A component's own update keeps it up too, on offer and under way.
    const release = { tag: "v0.5.1", title: "", notes: "", url: "u", published_utc: null };
    for (const phase of ["available", "downloading", "installing", "waiting", "error"] as const) {
      const own = downloadSections({
        launcher: launcher({ phase: "current" }),
        games: [{ ...games[0]!, updates: { server: { ...IDLE, phase, latest: release } } }],
      });
      expect(somethingWaits(own), phase).toBe(true);
    }
    // "Nothing waits" is said only when nothing waits and nothing is wrong.
    expect(allQuiet(quiet)).toBe(true);
    expect(allQuiet(refused)).toBe(false);
    expect(allQuiet(available)).toBe(false);
  });
});
