// The game's Mods section (views/Mods.svelte): what the window makes of the
// `game_mods` report. A pack is what Frosty Mod Manager built into the
// game's ModData; its rows are the pack's mods, with the details of the
// matching mod file when Frosty's mods folder is known. "All mod files"
// lists that folder instead.

import type { ModFile, ModPack, ModPackState, ModsReport, PackMod } from "../api/types";

/** The list's choice: one pack by name, or every mod file. */
export type ModChoice = `pack:${string}` | "files";

export interface ModRow {
  key: string;
  file: string;
  /** The title from the mod file, else as the pack recorded it, else the file name. */
  title: string;
  version: string | null;
  category: string | null;
  /** The mod file's details, when its folder is known and it was found. */
  details: ModFile | null;
  /** The pack's entry, on a pack's list. */
  entry: PackMod | null;
  /** What the row's right-hand column says. */
  status: string;
  /** The status is a problem (amber) or quiet (grey). */
  tone: "warn" | "soft" | "plain";
}

const STATE_LABELS: Record<ModPackState, string> = {
  ready: "Ready",
  incomplete: "Build not finished",
  "other-install": "Built for another copy of the game",
  outdated: "Built for an earlier game version",
  "not-built": "Not built yet",
};

export function packStateLabel(state: ModPackState): string {
  return STATE_LABELS[state];
}

/** Why a pack cannot be played as it is, or `null` when it can. */
export function packProblem(pack: ModPack): string | null {
  switch (pack.state) {
    case "incomplete":
      return "Frosty Mod Manager did not finish building this pack. Launch it once from Frosty Mod Manager to build it again.";
    case "other-install":
      return "This pack's Data folder leads to another copy of the game, or to one that is gone. Launch it from Frosty Mod Manager with this game folder to build it here.";
    case "outdated":
      return "This pack was built for an earlier version of the game, which has been updated since. Launch it once from Frosty Mod Manager to build it again.";
    case "not-built":
      return "Frosty Mod Manager has this pack, but it was never built in this game folder. Launch it once from Frosty Mod Manager to build it.";
    case "ready":
      return pack.changed_since_built
        ? "Mods were switched on or off in Frosty Mod Manager after this pack was built. Launch it once from Frosty Mod Manager to build it again."
        : null;
  }
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "2 packs · 6 mod files", or `null` when there is nothing at all. */
export function summaryLine(report: ModsReport): string | null {
  const parts: string[] = [];
  if (report.packs.length > 0) parts.push(plural(report.packs.length, "pack"));
  if (report.library) parts.push(plural(report.library.mods.length, "mod file"));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The tabs of Mods: each pack by name, then every mod file. */
export function modChoices(report: ModsReport): { value: ModChoice; label: string }[] {
  const choices: { value: ModChoice; label: string }[] = report.packs.map((pack) => ({
    value: `pack:${pack.name}`,
    label: pack.name,
  }));
  if (report.library) choices.push({ value: "files", label: "All Mod Files" });
  return choices;
}

/** The choice to open on: the pack the game plays with, else the first ready pack, else the first choice. */
export function firstChoice(report: ModsReport, picked: string | null = null): ModChoice | null {
  if (picked && report.packs.some((p) => p.name === picked)) return `pack:${picked}`;
  const ready = report.packs.find((p) => p.state === "ready");
  if (ready) return `pack:${ready.name}`;
  return modChoices(report)[0]?.value ?? null;
}

export function packOf(report: ModsReport, choice: ModChoice | null): ModPack | null {
  if (!choice?.startsWith("pack:")) return null;
  const name = choice.slice("pack:".length);
  return report.packs.find((p) => p.name === name) ?? null;
}

function fileNamed(report: ModsReport, file: string): ModFile | null {
  const lower = file.toLowerCase();
  return report.library?.mods.find((m) => m.file.toLowerCase() === lower) ?? null;
}

function entryStatus(entry: PackMod): Pick<ModRow, "status" | "tone"> {
  if (entry.built && entry.enabled === false) {
    return { status: "Switched off after this build", tone: "warn" };
  }
  if (entry.built) return { status: "In this pack", tone: "plain" };
  if (entry.enabled) return { status: "Switched on after this build", tone: "warn" };
  return { status: "Switched off", tone: "soft" };
}

/** The packs a mod file is built into. */
export function packsWith(report: ModsReport, file: string): string[] {
  const lower = file.toLowerCase();
  return report.packs
    .filter((p) => p.mods.some((m) => m.built && m.file.toLowerCase() === lower))
    .map((p) => p.name);
}

/** The rows for a choice, in load order for a pack, by title for the files. */
export function modRows(report: ModsReport, choice: ModChoice | null): ModRow[] {
  if (choice === "files") {
    return (report.library?.mods ?? []).map((details) => {
      const packs = packsWith(report, details.file);
      const unusable = details.kind === "other-game" || details.kind === "unreadable";
      return {
        key: `file:${details.file}`,
        file: details.file,
        title: details.title ?? details.file,
        version: details.version,
        category: details.category,
        details,
        entry: null,
        status: unusable
          ? kindLabel(details.kind)
          : packs.length === 0
            ? "In no pack"
            : packs.length === 1
              ? `In ${packs[0]}`
              : `In ${plural(packs.length, "pack")}`,
        tone: unusable ? "warn" : packs.length === 0 ? "soft" : "plain",
      };
    });
  }
  const pack = packOf(report, choice);
  if (!pack) return [];
  return pack.mods.map((entry) => {
    const details = fileNamed(report, entry.file);
    return {
      key: `${pack.name}:${entry.file}`,
      file: entry.file,
      title: details?.title ?? entry.name ?? entry.file,
      version: details?.version ?? entry.version,
      category: details?.category ?? entry.category,
      details,
      entry,
      ...entryStatus(entry),
    };
  });
}

export function kindLabel(kind: ModFile["kind"]): string {
  switch (kind) {
    case "mod":
      return "Mod";
    case "collection":
      return "Collection";
    case "legacy":
      return "Older mod format";
    case "other-game":
      return "For another game";
    case "unreadable":
      return "Could not be read";
  }
}

/** A sentence on a mod file this section can't fully describe, or `null`. */
export function kindNote(details: ModFile): string | null {
  switch (details.kind) {
    case "legacy":
      return "This mod uses an older Frosty format, so its author, description and pictures are not shown here. Frosty Mod Manager still reads it.";
    case "other-game":
      return `This mod was made for ${details.profile ?? "another game"}, not Need for Speed (2015). Frosty Mod Manager will not apply it.`;
    case "unreadable":
      return "This file could not be read as a Frosty mod. It may be damaged or from a newer Frosty.";
    default:
      return null;
  }
}

/** "nexusmods.com/needforspeed2016/mods/34" for showing; `null` when not a web address. */
export function linkText(link: string | null): string | null {
  if (!link) return null;
  try {
    const url = new URL(link);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.host.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}`;
  } catch {
    return null;
  }
}

/** Whether a pack can be switched on to play: only one Frosty finished here. */
export function canPlayPack(pack: ModPack): boolean {
  return pack.state === "ready";
}

/** What the play switch on a pack's tab says under its label. */
export function playNote(pack: ModPack, picked: string | null): string {
  const other = picked && picked !== pack.name ? ` This replaces "${picked}".` : "";
  return `The game starts with this pack's mods, as Frosty Mod Manager built them.${other} Off: the game starts without mods. To change what is in a pack, use Frosty Mod Manager.`;
}

/**
 * What stands between the picked pack and the next game, or `null`: the
 * server refuses a pack that is missing, unfinished or built elsewhere, and
 * a changed pack still plays the mods it was built with.
 */
export function playProblem(report: ModsReport, picked: string | null): string | null {
  if (!picked) return null;
  const pack = report.packs.find((p) => p.name === picked);
  if (!pack || pack.state === "not-built") {
    return `The pack "${picked}" is not in this game's ModData folder, so the game will not start with it. Switch on another pack, or play without mods.`;
  }
  if (pack.state !== "ready") {
    return `The pack "${picked}" cannot be played: ${packProblem(pack)}`;
  }
  return pack.changed_since_built
    ? `"${picked}" plays the mods it was built with, not the ones switched on in Frosty Mod Manager since. Launch it once from Frosty Mod Manager to build it again.`
    : null;
}

/** At most this many mod pictures in the hub's stack; the rest are "+N". */
export const STACK_LIMIT = 5;

/**
 * What the game plays with, for the hub: the picked pack when it can be
 * played, and the mods built into it, in load order. `null` when the game
 * folder has no packs at all (the hub then shows no mods card).
 */
export function activeMods(
  report: ModsReport,
  picked: string | null,
): { pack: ModPack | null; mods: ModRow[]; more: number } | null {
  if (report.packs.length === 0) return null;
  const pack = report.packs.find((p) => p.name === picked && p.state === "ready") ?? null;
  const mods = pack ? modRows(report, `pack:${pack.name}`).filter((r) => r.entry?.built) : [];
  return {
    pack,
    mods: mods.slice(0, STACK_LIMIT),
    more: Math.max(0, mods.length - STACK_LIMIT),
  };
}

/** Why a pack shows no mods: no list, an unreadable one, or none built in. */
export function emptyPackNote(pack: ModPack): string {
  if (pack.list === "unreadable") {
    return "This pack's mod list could not be read. Launch the pack once from Frosty Mod Manager to write it again.";
  }
  if (pack.list === "missing") {
    return pack.name.toLowerCase() === "editor"
      ? "Frosty Editor made this pack with its test launch, which records no mod list. Packs from Frosty Mod Manager show their mods here."
      : "Frosty Mod Manager records a pack's mods when it finishes building it, and this pack has no list: it may not have finished. Launch it once from Frosty Mod Manager.";
  }
  return "This pack was built with no mods switched on.";
}
