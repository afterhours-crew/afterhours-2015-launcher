// The game's own icon, read from its executable, for its tile on the home
// and its page. Letters stay on the tile without one.

import { inTauri } from "$lib/api/tauri";
import { api } from "../api/tauri";
import { iconMime } from "./icon";

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("cannot read the icon"));
    reader.readAsDataURL(blob);
  });
}

class GameIcon {
  /** A `data:` address, once read. */
  url = $state<string | null>(null);

  async load(): Promise<void> {
    if (!inTauri) return;
    try {
      const bytes = new Uint8Array(await api.gameIcon());
      if (bytes.length === 0) return;
      // A data: URL, since the window's content security policy allows
      // data: pictures and not blob: ones.
      this.url = await dataUrl(new Blob([bytes], { type: iconMime(bytes) }));
    } catch {
      // No icon (no game folder, or an executable without one): letters stay.
    }
  }
}

export const gameIcon = new GameIcon();
