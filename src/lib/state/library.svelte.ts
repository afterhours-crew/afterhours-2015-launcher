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

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("cannot read the icon"));
    reader.readAsDataURL(blob);
  });
}

export class GameLibrary {
  /** Browser preview only: games added in this tab. */
  previewAdded = $state<string[]>(previewStart());
  /** The games' own icons as data: URLs, by game id. */
  icons = $state<Record<string, string>>({});
  /** The rail's selected tile; the one after the last game is Add. */
  picked = $state(0);
  /** The selected game's hub is open: the row shrinks to the top and the
   *  game's details, Play and its sections show below (GameHub.svelte). */
  hub = $state(false);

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
      // A data: URL, since the window's content security policy allows
      // data: pictures and not blob: ones.
      const url = await dataUrl(new Blob([bytes], { type: iconMime(bytes) }));
      this.icons = { ...this.icons, [id]: url };
    } catch {
      // No icon (no game folder, or an executable without one): letters stay.
    }
  }
}

export const library = new GameLibrary();
