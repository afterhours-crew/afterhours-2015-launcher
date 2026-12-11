import { describe, expect, it } from "vitest";
import {
  backgroundChecks,
  bundledLine,
  candidateServers,
  downloadPage,
  effectiveMode,
  evaluateCandidate,
  firstRefusal,
  nextStep,
  offeredModes,
  serverLine,
  type BundledGame,
  type Candidate,
  type Offer,
} from "./updates";

const SHA = "e5ac1e6f28619595b657573a02ac92b04e77279e817bdfc1fc3432f894811efe";

/** This build: one game, with server v0.3.0. */
const RACER: BundledGame = { id: "racer", name: "Racer", serverTag: "v0.3.0" };
const KART: BundledGame = { id: "kart", name: "Kart", serverTag: "v1.2.0" };

function candidate(version: string, serverTag: string | null): Candidate {
  return {
    version,
    notes: "Notes",
    date: "2026-11-01T00:00:00Z",
    servers: { racer: serverTag ? { tag: serverTag, executable_sha256: SHA } : null },
  };
}

function evaluate(c: Candidate, skipped: string | null = null): Offer {
  return evaluateCandidate({
    currentVersion: "0.1.0",
    games: [RACER],
    candidate: c,
    skippedVersion: skipped,
  });
}

describe("the servers a candidate bundles", () => {
  const of = (rawJson: unknown) => candidateServers(rawJson, ["racer"]).racer;

  it("come from the manifest's games field, by game, and nothing else", () => {
    expect(
      of({
        version: "0.2.0",
        games: { racer: { server: { tag: "v0.4.0", executable_sha256: SHA } } },
      }),
    ).toEqual({ tag: "v0.4.0", executable_sha256: SHA });
    expect(of({ games: { racer: { server: { tag: "v0.4.0" } } } })).toEqual({
      tag: "v0.4.0",
      executable_sha256: null,
    });
    for (const bad of [
      null,
      "x",
      {},
      { games: null },
      { games: { racer: null } },
      { games: { racer: { server: null } } },
      { games: { racer: { server: { tag: "0.4.0" } } } },
      { games: { racer: { server: { tag: "v0.4.0/../../x" } } } },
      { games: { racer: { server: { tag: 4 } } } },
      // Another game's server is not this game's.
      { games: { kart: { server: { tag: "v0.4.0" } } } },
      // Nor is the field launchers read before games had modules.
      { server: { tag: "v0.4.0", executable_sha256: SHA } },
    ]) {
      expect(of(bad)).toBeNull();
    }
  });

  it("answer for each game asked about", () => {
    const manifest = {
      games: { racer: { server: { tag: "v0.4.0" } }, kart: { server: { tag: "v1.3.0" } } },
    };
    expect(candidateServers(manifest, ["racer", "kart", "boat"])).toEqual({
      racer: { tag: "v0.4.0", executable_sha256: null },
      kart: { tag: "v1.3.0", executable_sha256: null },
      boat: null,
    });
    expect(candidateServers(manifest, [])).toEqual({});
  });
});

describe("offers", () => {
  it("offers a newer launcher with the same or a newer server", () => {
    expect(evaluate(candidate("0.2.0", "v0.3.0"))).toEqual({
      kind: "offer",
      serverChanges: false,
      changes: [],
      skipped: false,
    });
    expect(evaluate(candidate("0.2.0", "v0.4.0"))).toEqual({
      kind: "offer",
      serverChanges: true,
      changes: [{ game: "racer", name: "Racer", from: "v0.3.0", to: "v0.4.0" }],
      skipped: false,
    });
  });

  it("never offers an older or equal launcher", () => {
    expect(evaluate(candidate("0.1.0", "v0.4.0"))).toEqual({ kind: "none" });
    expect(evaluate(candidate("0.0.9", "v0.4.0"))).toEqual({ kind: "none" });
    expect(evaluate(candidate("not-a-version", "v0.4.0"))).toEqual({ kind: "none" });
  });

  it("refuses a launcher that would downgrade the server", () => {
    const offer = evaluate(candidate("0.2.0", "v0.2.9"));
    expect(offer).toMatchObject({ kind: "refused", reason: "server-downgrade" });
    expect(offer.kind === "refused" && offer.message).toContain("v0.2.9");
    expect(evaluate(candidate("0.2.0", "v0.3.0-rc.1"))).toMatchObject({
      reason: "server-downgrade",
    });
  });

  it("refuses a launcher that does not say which server it bundles", () => {
    expect(evaluate(candidate("0.2.0", null))).toMatchObject({
      kind: "refused",
      reason: "server-unknown",
    });
  });

  it("marks a version the user skipped", () => {
    expect(evaluate(candidate("0.2.0", "v0.3.0"), "0.2.0")).toMatchObject({ skipped: true });
    expect(evaluate(candidate("0.2.1", "v0.3.0"), "0.2.0")).toMatchObject({ skipped: false });
  });
});

describe("several games", () => {
  const both = (racer: string | null, kart: string | null) =>
    evaluateCandidate({
      currentVersion: "0.1.0",
      games: [RACER, KART],
      candidate: {
        version: "0.2.0",
        notes: "",
        date: null,
        servers: {
          racer: racer ? { tag: racer, executable_sha256: SHA } : null,
          kart: kart ? { tag: kart, executable_sha256: null } : null,
        },
      },
      skippedVersion: null,
    });

  it("names each game whose server changes, and only those", () => {
    expect(both("v0.3.0", "v1.3.0")).toEqual({
      kind: "offer",
      serverChanges: true,
      changes: [{ game: "kart", name: "Kart", from: "v1.2.0", to: "v1.3.0" }],
      skipped: false,
    });
    expect(both("v0.4.0", "v1.3.0")).toMatchObject({
      changes: [{ game: "racer" }, { game: "kart" }],
    });
  });

  it("refuses when any game's server is older or not named", () => {
    const older = both("v0.4.0", "v1.1.0");
    expect(older).toMatchObject({ kind: "refused", reason: "server-downgrade" });
    expect(older.kind === "refused" && older.message).toContain("Kart server v1.1.0");
    expect(both("v0.4.0", null)).toMatchObject({ kind: "refused", reason: "server-unknown" });
  });

  it("offers a launcher with no bundled servers to ask about", () => {
    expect(
      evaluateCandidate({
        currentVersion: "0.1.0",
        games: [],
        candidate: { version: "0.2.0", notes: "", date: null, servers: {} },
        skippedVersion: null,
      }),
    ).toEqual({ kind: "offer", serverChanges: false, changes: [], skipped: false });
  });
});

describe("the install gate", () => {
  const shut = { allowed: false, reason: "live-session", message: "Racer is running." } as const;

  it("is open when every game allows it, and with no games to ask", () => {
    expect(firstRefusal([])).toEqual({ allowed: true });
    expect(firstRefusal([{ allowed: true }, { allowed: true }])).toEqual({ allowed: true });
  });

  it("is the first game's refusal when any game says no", () => {
    expect(firstRefusal([{ allowed: true }, shut])).toBe(shut);
  });
});

describe("what an update does to the servers, in words", () => {
  const same = evaluate(candidate("0.2.0", "v0.3.0"));
  const newer = evaluate(candidate("0.2.0", "v0.4.0"));

  it("says the server stays or changes, and that saves are copied before a change", () => {
    expect(serverLine(same, [RACER], true)).toBe("Same server, v0.3.0.");
    expect(serverLine(same, [RACER], false)).toBe("Bundles the same server, v0.3.0.");
    expect(serverLine(newer, [RACER], true)).toBe(
      "Server v0.3.0 → v0.4.0. Your saves are copied first.",
    );
    expect(serverLine(newer, [RACER], false)).toBe(
      "Bundles server v0.4.0 (you have v0.3.0). Your saves are copied to the data folder's backups first.",
    );
  });

  it("names the games when there are several", () => {
    const offer: Offer = {
      kind: "offer",
      serverChanges: true,
      changes: [{ game: "kart", name: "Kart", from: "v1.2.0", to: "v1.3.0" }],
      skipped: false,
    };
    expect(serverLine(offer, [RACER, KART], true)).toBe(
      "Kart server v1.2.0 → v1.3.0. Your saves are copied first.",
    );
    expect(serverLine({ ...offer, serverChanges: false, changes: [] }, [RACER, KART], true)).toBe(
      "Same servers.",
    );
  });

  it("says nothing without an offer or without bundled servers", () => {
    expect(serverLine(null, [RACER], true)).toBeNull();
    expect(serverLine({ kind: "none" }, [RACER], true)).toBeNull();
    expect(serverLine(same, [], true)).toBeNull();
  });

  it("names the bundled servers for the status line", () => {
    expect(bundledLine([RACER])).toBe("server v0.3.0");
    expect(bundledLine([RACER, KART])).toBe("Racer server v0.3.0, Kart server v1.2.0");
    expect(bundledLine([])).toBe("");
    expect(bundledLine([{ ...RACER, serverTag: "" }])).toBe("");
  });
});

describe("what happens next", () => {
  const offer: Offer = {
    kind: "offer",
    serverChanges: true,
    changes: [{ game: "racer", name: "Racer", from: "v0.3.0", to: "v0.4.0" }],
    skipped: false,
  };
  const open = { allowed: true } as const;
  const shut = { allowed: false, reason: "live-session", message: "m" } as const;
  const step = (input: Partial<Parameters<typeof nextStep>[0]>) =>
    nextStep({
      mode: "ask",
      offer,
      gate: open,
      dismissed: false,
      manual: false,
      canInstall: true,
      ...input,
    });

  it("asks in Ask mode unless dismissed or skipped", () => {
    expect(step({})).toBe("banner");
    expect(step({ dismissed: true })).toBe("nothing");
    expect(step({ offer: { ...offer, skipped: true } })).toBe("nothing");
    // A check the user asked for shows even a skipped version.
    expect(step({ offer: { ...offer, skipped: true }, manual: true })).toBe("banner");
  });

  it("installs in Auto mode only when the gate is open", () => {
    expect(step({ mode: "auto" })).toBe("install");
    expect(step({ mode: "auto", gate: shut })).toBe("wait");
    expect(step({ mode: "auto", gate: null })).toBe("wait");
  });

  it("does nothing in Off mode unless asked", () => {
    expect(step({ mode: "off" })).toBe("nothing");
    expect(step({ mode: "off", manual: true })).toBe("banner");
    expect(backgroundChecks("off")).toBe(false);
    expect(backgroundChecks("ask")).toBe(true);
    expect(backgroundChecks("auto")).toBe(true);
  });

  it("does nothing without an offer", () => {
    expect(step({ offer: { kind: "none" }, manual: true })).toBe("nothing");
    expect(
      step({ offer: { kind: "refused", reason: "server-downgrade", message: "m" }, mode: "auto" }),
    ).toBe("nothing");
  });

  it("never installs from a no-install copy: Auto asks, with the download page", () => {
    for (const gate of [open, shut, null]) {
      expect(step({ mode: "auto", gate, canInstall: false })).toBe("banner");
    }
    expect(step({ mode: "auto", canInstall: false, dismissed: true })).toBe("nothing");
    expect(step({ mode: "ask", canInstall: false })).toBe("banner");
    expect(step({ mode: "off", canInstall: false })).toBe("nothing");
    expect(step({ mode: "off", canInstall: false, manual: true })).toBe("banner");
  });
});

describe("a copy that runs without installing", () => {
  it("offers the release page of the new version, and only for a plain version", () => {
    expect(downloadPage("0.2.0")).toBe(
      "https://github.com/afterhours-crew/afterhours-2015-launcher/releases/tag/v0.2.0",
    );
    expect(downloadPage("1.0.0-rc.1")).toBe(
      "https://github.com/afterhours-crew/afterhours-2015-launcher/releases/tag/v1.0.0-rc.1",
    );
    for (const bad of ["", "v0.2.0", "0.2", "0.2.0/../../evil", "0.2.0?x=1", "01.2.0"]) {
      expect(downloadPage(bad)).toBeNull();
    }
  });

  it("offers Ask and Off, and acts on a saved Automatic as Ask", () => {
    expect(offeredModes(true)).toEqual(["ask", "auto", "off"]);
    expect(offeredModes(false)).toEqual(["ask", "off"]);
    expect(effectiveMode("auto", false)).toBe("ask");
    expect(effectiveMode("auto", true)).toBe("auto");
    expect(effectiveMode("off", false)).toBe("off");
  });
});
