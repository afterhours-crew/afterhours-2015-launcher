// Which games the player has added, which tile the home has selected, and
// whether the selected game's hub is open.
//
// In the desktop window a game is added once its own setup says so
// (GameModule.added). The browser preview has no settings: games added
// there last for the browser tab.

import { inTauri } from "$lib/api/tauri";
import type { GameModule } from "$lib/games/module";

const PREVIEW_KEY = "afterhours.preview.added";

function previewStart(key: string): string[] {
  if (inTauri || typeof sessionStorage === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export class GameLibrary {
  /** Browser preview only: games added in this tab. */
  previewAdded = $state<string[]>([]);
  private previewKey = PREVIEW_KEY;

  restorePreview(profile: number): void {
    this.previewKey = profile === 1 ? PREVIEW_KEY : `${PREVIEW_KEY}.${profile}`;
    this.previewAdded = previewStart(this.previewKey);
  }

  /** The rail's selected tile; the ones after the last game are Add and Settings. */
  picked = $state(0);
  /** The selected game's hub is open: the row shrinks to the top and the
   *  game's details, Play and its sections show below (the game's Hub). */
  hub = $state(false);

  isAdded(game: GameModule): boolean {
    return inTauri ? game.added : this.previewAdded.includes(game.id);
  }

  /** After a setup finishes. The desktop window's game records it itself. */
  markAdded(id: string): void {
    if (inTauri || this.previewAdded.includes(id)) return;
    this.previewAdded = [...this.previewAdded, id];
    try {
      sessionStorage.setItem(this.previewKey, JSON.stringify(this.previewAdded));
    } catch {
      // A preview that cannot store just forgets on reload.
    }
  }
}

export const library = new GameLibrary();
