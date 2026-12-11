// Downloads, as the console's: what the launcher and each game's
// components are at, and what can be had for them (components/Downloads.svelte,
// opened from the top row's icon). Pure functions: the words on screen are
// tested without a window.
//
// A component is a part of a game with releases of its own, such as its
// server; games/games.json says where each comes from and the key its own
// updates must be signed with. A component with a key is looked up and
// updated on its own (components.svelte.ts): its row offers the release,
// shows the download, and says why it waits. One without a key arrives
// with the launcher, and its row shows what the next launcher brings.

import type { ComponentSource } from "$lib/games/module";
import { fraction, notesLine, progressText, type ComponentState } from "./componentflow";
import type { Phase } from "./updater.svelte";
import type { Candidate, Offer } from "./updates";

/** What a row asks for: nothing, something to have, work under way, or a problem. */
export type DownloadTone = "plain" | "update" | "busy" | "warn";

/** What pressing a row does. */
export type DownloadAction =
  | { kind: "install" }
  | { kind: "download" }
  | { kind: "check" }
  | { kind: "open"; url: string }
  /** A component release's page, as its check found it. */
  | { kind: "notes"; url: string }
  /** Download and install a component's own update. */
  | { kind: "component"; game: string; component: string }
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
  /**
   * A bar under the row while something is fetched: how full it is (0 to 1),
   * or `"unknown"` when the size is not known. `null` for no bar.
   */
  progress: number | "unknown" | null;
}

export interface DownloadSection {
  id: string;
  title: string;
  rows: DownloadRow[];
}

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
  const row = { id: "launcher", label: "Afterhours Launcher", progress: null };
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
      const amount = progressText(state.progress);
      return {
        ...row,
        value: amount ? `Downloading · ${amount}` : "Downloading",
        detail: next ? `Version ${next}. It installs when the download is done.` : "",
        tone: "busy",
        action: null,
        progress: fraction(state.progress) ?? "unknown",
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

/** The host a component's releases come from, as people read it. */
export function releasesHost(releases: string): string {
  try {
    return new URL(releases).host;
  } catch {
    return releases;
  }
}

/**
 * A game's components: the version in use, the component's own update when
 * it has one (on offer, under way, waiting or failed), else what the
 * launcher update on offer brings for it. An update on offer gets a second
 * row for its release notes.
 */
export function componentRows(input: {
  game: { id: string };
  sources: readonly ComponentSource[];
  /** Each component's version in use, by component id. */
  versions: Readonly<Record<string, string | null>>;
  /** Each component's own update, by component id; none for most. */
  updates?: Readonly<Record<string, ComponentState>>;
  offer: Offer | null;
  /** The launcher version on offer, which brings the change. */
  candidateVersion: string | null;
}): DownloadRow[] {
  const changes = input.offer?.kind === "offer" ? input.offer.changes : [];
  return input.sources.flatMap((source): DownloadRow[] => {
    const version = input.versions[source.id] ?? null;
    const from = `From ${releasesHost(source.releases)}.`;
    const row = {
      id: `${input.game.id}:${source.id}`,
      label: source.name,
      progress: null,
    };
    const start = { kind: "component", game: input.game.id, component: source.id } as const;
    // Pressing a settled row looks for updates again.
    const page = { kind: "check" } as const;

    const own = input.updates?.[source.id];
    const next = own?.latest?.tag ?? null;
    if (own && own.phase !== "idle") {
      const notes: DownloadRow[] = own.latest
        ? [
            {
              id: `${row.id}:notes`,
              label: `What's New in ${own.latest.tag}`,
              value: "Release notes",
              detail: notesLine(own.latest.notes) || own.latest.title,
              tone: "plain",
              action: own.latest.url ? { kind: "notes", url: own.latest.url } : null,
              progress: null,
            },
          ]
        : [];
      switch (own.phase) {
        case "checking":
          return [
            {
              ...row,
              value: "Checking…",
              detail: `Looking for a newer release. ${from}`,
              tone: "busy",
              action: null,
            },
          ];
        case "available":
          return [
            {
              ...row,
              value: `${own.missing ? "Not installed" : (version ?? "This version")} → ${next}`,
              detail: own.missing
                ? `Needed to play. Press to download and install it; it is checked against its publisher's signature first. ${from}`
                : `Press to download and install. It never installs while you're playing, and your saves are copied first. ${from}`,
              tone: "update",
              action: start,
            },
            ...notes,
          ];
        case "downloading": {
          const amount = progressText(own.progress);
          return [
            {
              ...row,
              value: amount ? `Downloading · ${amount}` : "Downloading",
              detail: `${next}. It is checked against its publisher's signature, then installed.`,
              tone: "busy",
              action: null,
              progress: fraction(own.progress) ?? "unknown",
            },
          ];
        }
        case "installing":
          return [
            {
              ...row,
              value: "Installing…",
              detail: `${next}. Your saves are copied first.`,
              tone: "busy",
              action: null,
              progress: 1,
            },
          ];
        case "waiting":
          return [
            {
              ...row,
              value: `${next} waits`,
              detail: `${own.message ?? "It installs once no game runs."} Press to try again.`,
              tone: "update",
              action: start,
            },
            ...notes,
          ];
        case "error":
          return [
            {
              ...row,
              value: next
                ? `${next} did not install`
                : own.missing
                  ? "Not installed"
                  : "Check failed",
              detail: `${own.message ?? "Something went wrong."} Press to try again.`,
              tone: "warn",
              action: next ? start : page,
            },
            ...notes,
          ];
        case "done":
          return [
            {
              ...row,
              value: `${next ?? version} · Updated`,
              detail: `Installed just now. ${from}`,
              tone: "plain",
              action: page,
            },
          ];
      }
    }

    // The launcher's updates name a game's server; it is the component called so.
    const change =
      source.id === "server" ? changes.find((c) => c.game === input.game.id) : undefined;
    if (change) {
      return [
        {
          ...row,
          value: `${change.from} → ${change.to}`,
          detail: `Comes with launcher ${input.candidateVersion ?? "update"}; your saves are copied first. ${from}`,
          tone: "update",
          action: page,
        },
      ];
    }
    return [
      {
        ...row,
        value: version ?? "Not installed",
        detail: source.publicKey
          ? `${from} It updates on its own, signed by its publisher, and with the launcher.`
          : `${from} It updates with the launcher.`,
        tone: "plain",
        action: page,
      },
    ];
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
    updates?: Readonly<Record<string, ComponentState>>;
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
          ...(game.updates ? { updates: game.updates } : {}),
          offer: input.launcher.offer,
          candidateVersion: input.launcher.candidate?.version ?? null,
        }),
      })),
  ];
}

/**
 * Something waits: an update that can be had, one under way, or one that
 * failed and can be tried again. The top row shows its icon only then.
 */
export function somethingWaits(sections: readonly DownloadSection[]): boolean {
  return sections.some((section) =>
    section.rows.some(
      (row) =>
        row.tone === "update" ||
        row.tone === "busy" ||
        row.action?.kind === "install" ||
        row.action?.kind === "download" ||
        row.action?.kind === "component",
    ),
  );
}

/** Nothing to do and nothing wrong: every row is as new as the launcher knows. */
export function allQuiet(sections: readonly DownloadSection[]): boolean {
  return sections.every((section) => section.rows.every((row) => row.tone === "plain"));
}
