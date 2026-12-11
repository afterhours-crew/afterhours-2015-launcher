// The launcher's own records: its settings and what it knows about itself.
// A game's records (its settings, its server's reports) are in the game's
// module, games/<id>/window/api/types.ts.

export type UpdateMode = "ask" | "auto" | "off";

export interface UpdateSettings {
  mode: UpdateMode;
  skipped_version: string | null;
}

/** The launcher's slice of `settings.json`; each game keeps its own. */
export interface LauncherSettings {
  updates: UpdateSettings;
  /** How many times the window has opened (src/lib/state/support.ts). */
  launches: number;
  /** When the support line was last shown, UTC. */
  support_shown_utc: string | null;
  /** The games the player lets show what they are doing on Discord, by id. */
  discord: Record<string, boolean>;
}

export function emptyLauncherSettings(): LauncherSettings {
  return {
    updates: { mode: "ask", skipped_version: null },
    launches: 0,
    support_shown_utc: null,
    discord: {},
  };
}

/** What the launcher knows about its own build and this PC. */
export interface LauncherInfo {
  launcher_version: string;
  updater: {
    endpoint: string | null;
    configured: boolean;
    /** Running from the no-install ZIP: updates open their download page. */
    portable: boolean;
  };
  debug_build: boolean;
  /** The signed-in user's name, for "Hide my user name"; `null` when unknown. */
  user_name: string | null;
}

export interface BackedUpFile {
  path: string;
  bytes: number;
  sha256: string;
}

/** A game's saves, copied aside before an update changes its server. */
export interface BackupReport {
  folder: string | null;
  files: BackedUpFile[];
}
