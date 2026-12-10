// Downloads, as the console's: what the launcher and each game's
// components are at, and what can be had for them (components/Downloads.svelte,
// opened from the top row's icon). Pure functions: the words on screen are
// tested without a window.
//
// A component is a part of a game with releases of its own, such as its
// server; games/games.json says where each comes from and the key its own
// updates must be signed with. Today a component arrives with the launcher,
// so its row shows the version in use and what the next launcher brings for
// it. A component with a key will get updates of its own here.

import type { ComponentSource } from "$lib/games/module";
import type { Phase } from "./updater.svelte";
import type { Candidate, Offer } from "./updates";
import { UPCOMING } from "./upcoming";

/** What a row asks for: nothing, something to have, work under way, or a problem. */
export type DownloadTone = "plain" | "update" | "busy" | "warn";

/** What pressing a row does. */
export type DownloadAction =
  | { kind: "install" }
  | { kind: "download" }
  | { kind: "check" }
  | { kind: "open"; url: string }
  | null;

export interface DownloadRow {
  id: string;
  label: string;
  /** At the row's right: the version, and what stands with it. */
  value: string;
  /** Under the label while the row is highlighted. */
  detail: string;
  tone: DownloadTone;
  action: DownloadAction;
}

export interface DownloadSection {
  id: string;
  title: string;
  rows: DownloadRow[];
}

const megabytes = (bytes: number) => (bytes / 1_048_576).toFixed(1);

export interface LauncherState {
  /** This build's version; `null` in the browser preview. */
  version: string | null;
  phase: Phase;
  candidate: Candidate | null;
  offer: Offer | null;
  /** This copy can install updates; a no-install copy opens their download page. */
  canInstall: boolean;
  message: string | null;
  progress: { downloaded: number; total: number | null } | null;
  checkedAt: Date | null;
}

/** The launcher's own row. */
export function launcherRow(state: LauncherState): DownloadRow {
  const row = { id: "launcher", label: "Afterhours Launcher" };
  const version = state.version ?? "This build";
  const next = state.candidate?.version ?? null;
  switch (state.phase) {
    case "checking":
      return {
        ...row,
        value: "Checking…",
        detail: "Looking for a newer version.",
        tone: "busy",
        action: null,
      };
    case "downloading": {
      const p = state.progress;
      const amount = !p
        ? ""
        : p.total
          ? ` · ${megabytes(p.downloaded)} of ${megabytes(p.total)} MB`
          : ` · ${megabytes(p.downloaded)} MB`;
      return {
        ...row,
        value: `Downloading${amount}`,
        detail: next ? `Version ${next}. It installs when the download is done.` : "",
        tone: "busy",
        action: null,
      };
    }
    case "installing":
      return {
        ...row,
        value: "Installing…",
        detail: "The launcher closes and reopens by itself.",
        tone: "busy",
        action: null,
      };
    case "waiting":
      return {
        ...row,
        value: next ? `${next} waits` : "Waiting",
        detail: state.message ?? "It installs once no session runs.",
        tone: "update",
        action: state.canInstall ? { kind: "install" } : { kind: "download" },
      };
    case "refused":
      return {
        ...row,
        value: "Not offered",
        detail: state.message ?? "An update was found but is not offered.",
        tone: "warn",
        action: { kind: "check" },
      };
    case "error":
      return {
        ...row,
        value: next ? `${next} did not install` : "Check failed",
        detail: `${state.message ?? "The last check failed."} Press to try again.`,
        tone: "warn",
        action: next && state.offer?.kind === "offer" ? update(state) : { kind: "check" },
      };
    case "available":
      if (next && state.offer?.kind === "offer") {
        return {
          ...row,
          value: state.version ? `${state.version} → ${next}` : `${next} available`,
          detail: state.canInstall
            ? "Press to update. It never installs while you're playing."
            : "Press to open its download page: this copy runs without installing.",
          tone: "update",
          action: update(state),
        };
      }
    // An offer that went away reads as up to date.
    // falls through
    default: {
      const at = state.checkedAt?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return {
        ...row,
        value: state.phase === "current" ? `${version} · Up to date` : version,
        detail: `Press to check for a newer version.${at ? ` Last checked ${at}.` : ""}`,
        tone: "plain",
        action: { kind: "check" },
      };
    }
  }
}

function update(state: LauncherState): DownloadAction {
  return state.canInstall ? { kind: "install" } : { kind: "download" };
}

/** A component's releases on GitHub: the one in use when it is a plain tag, else all of them. */
export function releasePage(repository: string, version: string | null): string {
  const base = `https://github.com/${repository}/releases`;
  return version && /^v\d[0-9A-Za-z.-]{0,40}$/.test(version) ? `${base}/tag/${version}` : base;
}

/**
 * A game's components: the version in use, and what the launcher update on
 * offer brings for them.
 */
export function componentRows(input: {
  game: { id: string };
  sources: readonly ComponentSource[];
  /** Each component's version in use, by component id. */
  versions: Readonly<Record<string, string | null>>;
  offer: Offer | null;
  /** The launcher version on offer, which brings the change. */
  candidateVersion: string | null;
}): DownloadRow[] {
  const changes = input.offer?.kind === "offer" ? input.offer.changes : [];
  return input.sources.map((source) => {
    const version = input.versions[source.id] ?? null;
    // The launcher's updates name a game's server; it is the component called so.
    const change =
      source.id === "server" ? changes.find((c) => c.game === input.game.id) : undefined;
    const from = `From github.com/${source.repository}.`;
    const row = {
      id: `${input.game.id}:${source.id}`,
      label: source.name,
      action: { kind: "open", url: releasePage(source.repository, version) } as const,
    };
    if (change) {
      return {
        ...row,
        value: `${change.from} → ${change.to}`,
        detail: `Comes with launcher ${input.candidateVersion ?? "update"}; your saves are copied first. ${from}`,
        tone: "update",
      };
    }
    return {
      ...row,
      value: version ?? "Not known",
      detail: source.publicKey
        ? `${from} Updates of its own, signed by its publisher: ${UPCOMING.toLowerCase()}. Until then it updates with the launcher.`
        : `${from} It updates with the launcher.`,
      tone: "plain",
    };
  });
}

/** The launcher first, then each game that has components. */
export function downloadSections(input: {
  launcher: LauncherState;
  games: readonly {
    id: string;
    name: string;
    sources: readonly ComponentSource[];
    versions: Readonly<Record<string, string | null>>;
  }[];
}): DownloadSection[] {
  return [
    { id: "launcher", title: "Launcher", rows: [launcherRow(input.launcher)] },
    ...input.games
      .filter((game) => game.sources.length > 0)
      .map((game) => ({
        id: game.id,
        title: game.name,
        rows: componentRows({
          game,
          sources: game.sources,
          versions: game.versions,
          offer: input.launcher.offer,
          candidateVersion: input.launcher.candidate?.version ?? null,
        }),
      })),
  ];
}

/** Something waits: an update that can be had, or one under way. The top row's dot. */
export function somethingWaits(sections: readonly DownloadSection[]): boolean {
  return sections.some((section) =>
    section.rows.some((row) => row.tone === "update" || row.tone === "busy"),
  );
}

/** Nothing to do and nothing wrong: every row is as new as the launcher knows. */
export function allQuiet(sections: readonly DownloadSection[]): boolean {
  return sections.every((section) => section.rows.every((row) => row.tone === "plain"));
}
