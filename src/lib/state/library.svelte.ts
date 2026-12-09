// The games the player has added, which one the home has selected, and each
// added game's icon read from its executable.
//
// In the desktop window Need for Speed counts as added once its setup has
// finished (`first_run_done` in settings), so a launcher set up before the
// console home opens with the game already on the rail. The browser preview
// has no settings: games added there last for the browser tab.

import { api, inTauri } from "$lib/api/tauri";
import { iconMime } from "./games";
import { session } from "./session.svelte";

const PREVIEW_KEY = "afterhours.preview.added";

function previewStart(): string[] {
  if (inTauri || typeof sessionStorage === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(PREVIEW_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export class GameLibrary {
  /** Browser preview only: games added in this tab. */
  previewAdded = $state<string[]>(previewStart());
  /** Object URLs of the games' own icons, by game id. */
  icons = $state<Record<string, string>>({});
  /** The rail's selected tile; the one after the last game is Add. */
  picked = $state(0);

  get added(): ReadonlySet<string> {
    if (inTauri) return new Set(session.settings.first_run_done ? ["nfs16"] : []);
    return new Set(this.previewAdded);
  }

  /** After a setup finishes. The desktop window records it in settings. */
  markAdded(id: string): void {
    if (inTauri || this.previewAdded.includes(id)) return;
    this.previewAdded = [...this.previewAdded, id];
    try {
      sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(this.previewAdded));
    } catch {
      // A preview that cannot store just forgets on reload.
    }
  }

  /** Reads the game's icon from its executable; letters stay on the tile without one. */
  async loadIcon(id: string): Promise<void> {
    if (!inTauri || id !== "nfs16") return;
    try {
      const bytes = new Uint8Array(await api.gameIcon());
      if (bytes.length === 0) return;
      const url = URL.createObjectURL(new Blob([bytes], { type: iconMime(bytes) }));
      const old = this.icons[id];
      this.icons = { ...this.icons, [id]: url };
      if (old) URL.revokeObjectURL(old);
    } catch {
      // No icon (no game folder, or an executable without one): letters stay.
    }
  }
}

export const library = new GameLibrary();
