// Update decisions as pure functions: whether a found update is offered,
// whether it may install now, whether saves are copied first, and what the
// window does next in each mode. The updater store (updater.svelte.ts) only
// carries these out; docs/ROADMAP.md states the rules.
//
// - Never install while a session runs: each game says whether its server
//   may be replaced now (GameModule.updates.gate), failing closed.
// - Before an update that changes a game's bundled server, copy that game's
//   saves.
// - Never offer a downgrade, of the launcher or of a server it bundles:
//   a newer server may migrate saves forward, and older servers refuse them.
// - Checks are background work: bounded, silent offline, never in Play's way.

import type { UpdateMode } from "$lib/api/types";
import type { Gate } from "$lib/games/module";
import { compareVersions, isNewer } from "./version";

/** First background check after start-up, then every six hours. */
export const FIRST_CHECK_DELAY_MS = 8_000;
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** Bound on one check, so an offline machine fails fast and quietly. */
export const CHECK_TIMEOUT_MS = 15_000;
/** How often a waiting automatic update asks again whether a session ended. */
export const WAIT_RETRY_MS = 60_000;

export const RELEASES_URL = "https://github.com/afterhours-crew/afterhours-2015-launcher/releases";

/** A server a candidate bundles for a game, from `games.<id>.server` in latest.json. */
export interface CandidateServer {
  tag: string;
  executable_sha256: string | null;
}

export interface Candidate {
  version: string;
  notes: string;
  date: string | null;
  /** The server the candidate bundles for each game asked about, by game id. */
  servers: Record<string, CandidateServer | null>;
}

/** A game of this build and the server it bundles for it now. */
export interface BundledGame {
  id: string;
  name: string;
  serverTag: string;
}

/** A game whose server an update changes. */
export interface ServerChange {
  game: string;
  name: string;
  from: string;
  to: string;
}

const TAG = /^v(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(-[0-9A-Za-z.-]{1,64})?$/;

function readServer(server: unknown): CandidateServer | null {
  if (typeof server !== "object" || server === null) return null;
  const { tag, executable_sha256 } = server as Record<string, unknown>;
  if (typeof tag !== "string" || !TAG.test(tag)) return null;
  const sha =
    typeof executable_sha256 === "string" && /^[0-9a-f]{64}$/.test(executable_sha256)
      ? executable_sha256
      : null;
  return { tag, executable_sha256: sha };
}

/**
 * Read each of `games`' servers from the update manifest
 * (`games.<id>.server`, which the release adds to latest.json); anything
 * missing or malformed is `null`.
 */
export function candidateServers(
  rawJson: unknown,
  games: readonly string[],
): Record<string, CandidateServer | null> {
  const listed =
    typeof rawJson === "object" && rawJson !== null ? (rawJson as { games?: unknown }).games : null;
  const byId = typeof listed === "object" && listed !== null ? listed : {};
  return Object.fromEntries(
    games.map((id) => {
      const entry = (byId as Record<string, unknown>)[id];
      const server =
        typeof entry === "object" && entry !== null ? (entry as { server?: unknown }).server : null;
      return [id, readServer(server)];
    }),
  );
}

export type Offer =
  | { kind: "none" }
  | {
      kind: "refused";
      reason: "server-downgrade" | "server-unknown";
      message: string;
    }
  | { kind: "offer"; serverChanges: boolean; changes: ServerChange[]; skipped: boolean };

/** Whether a found update is offered at all. */
export function evaluateCandidate(input: {
  currentVersion: string;
  games: readonly BundledGame[];
  candidate: Candidate;
  skippedVersion: string | null;
}): Offer {
  const { candidate } = input;
  if (!isNewer(candidate.version, input.currentVersion)) return { kind: "none" };
  const changes: ServerChange[] = [];
  for (const game of input.games) {
    const server = candidate.servers[game.id] ?? null;
    if (!server) {
      return {
        kind: "refused",
        reason: "server-unknown",
        message: `Launcher ${candidate.version} does not say which ${game.name} server it bundles, so it is not offered. Your saves stay as they are.`,
      };
    }
    const order = compareVersions(server.tag, game.serverTag);
    if (order === null) {
      return {
        kind: "refused",
        reason: "server-unknown",
        message: `Launcher ${candidate.version} names ${game.name} server ${server.tag}, which is not a version. It is not offered.`,
      };
    }
    if (order < 0) {
      return {
        kind: "refused",
        reason: "server-downgrade",
        message: `Launcher ${candidate.version} bundles ${game.name} server ${server.tag}, older than your ${game.serverTag}. Older servers refuse saves a newer one has upgraded, so it is not offered.`,
      };
    }
    if (order > 0) {
      changes.push({ game: game.id, name: game.name, from: game.serverTag, to: server.tag });
    }
  }
  return {
    kind: "offer",
    serverChanges: changes.length > 0,
    changes,
    skipped: input.skippedVersion === candidate.version,
  };
}

/** The first game that says no decides; with none, the update may install. */
export function firstRefusal(gates: readonly Gate[]): Gate {
  return gates.find((gate) => !gate.allowed) ?? { allowed: true };
}

export type { Gate };

/** "server v0.5.0", or each game's by name when there are several; "" with none. */
export function bundledLine(games: readonly BundledGame[]): string {
  const known = games.filter((game) => game.serverTag);
  if (known.length === 1) return `server ${known[0]!.serverTag}`;
  return known.map((game) => `${game.name} server ${game.serverTag}`).join(", ");
}

/**
 * What an offered update does to the bundled servers, in a sentence: short
 * for the banner, fuller for Settings. `null` when there is nothing to say.
 */
export function serverLine(
  offer: Offer | null,
  games: readonly BundledGame[],
  short: boolean,
): string | null {
  if (offer?.kind !== "offer" || games.length === 0) return null;
  const single = games.length === 1;
  if (offer.changes.length === 0) {
    const same = single ? `the same server, ${games[0]!.serverTag}` : "the same servers";
    return short ? `${same[4]!.toUpperCase()}${same.slice(5)}.` : `Bundles ${same}.`;
  }
  const saves = short
    ? "Your saves are copied first."
    : "Your saves are copied to the data folder's backups first.";
  const parts = offer.changes.map((change) => {
    const server = single ? "server" : `${change.name} server`;
    return short
      ? `${server} ${change.from} → ${change.to}`
      : `${server} ${change.to} (you have ${change.from})`;
  });
  const line = short ? parts.join("; ") : `Bundles ${parts.join(" and ")}`;
  return `${line[0]!.toUpperCase()}${line.slice(1)}. ${saves}`;
}

export type Step = "nothing" | "banner" | "install" | "wait";

/**
 * What the window does with an offer. Ask shows a banner unless the user
 * said Later or skipped this version; Auto installs when the gate allows and
 * otherwise waits; Off only reacts to a check the user asked for. A copy
 * that cannot install (the no-install ZIP) treats Auto as Ask: its banner
 * offers the download page.
 */
export function nextStep(input: {
  mode: UpdateMode;
  offer: Offer;
  gate: Gate | null;
  dismissed: boolean;
  manual: boolean;
  canInstall: boolean;
}): Step {
  if (input.offer.kind !== "offer") return "nothing";
  if (input.manual) return "banner";
  if (input.mode === "off") return "nothing";
  if (input.mode === "auto" && input.canInstall) {
    return input.gate?.allowed ? "install" : "wait";
  }
  if (input.offer.skipped || input.dismissed) return "nothing";
  return "banner";
}

const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(-[0-9A-Za-z.-]{1,64})?$/;

/**
 * The release page of launcher `version`, where a no-install copy sends its
 * user for the new ZIP. `null` for anything that is not a plain version, so
 * the page is always this repository's.
 */
export function downloadPage(version: string): string | null {
  return VERSION.test(version) ? `${RELEASES_URL}/tag/v${version}` : null;
}

/** The modes Settings offers: a copy that cannot install has no Automatic. */
export function offeredModes(canInstall: boolean): UpdateMode[] {
  return canInstall ? ["ask", "auto", "off"] : ["ask", "off"];
}

/** The mode a copy acts on: Automatic saved by an installed copy is Ask here. */
export function effectiveMode(mode: UpdateMode, canInstall: boolean): UpdateMode {
  return !canInstall && mode === "auto" ? "ask" : mode;
}

export function backgroundChecks(mode: UpdateMode): boolean {
  return mode !== "off";
}
