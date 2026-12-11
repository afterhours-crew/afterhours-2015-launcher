// The launcher's component API, as the window calls it
// (src-tauri/src/components/registry.rs; docs/GAME-MODULES.md, "The
// component API"). Every game's components go through these, by game and
// component id; a game has no component commands of its own.

import type { ComponentCheck } from "$lib/games/module";
import { invoke, onEvent } from "./tauri";

/** How a component's release in use came to this PC. */
export type ComponentOrigin = "downloaded" | "taken-over";

/** A registered component, as Settings and Downloads show it. */
export interface ComponentInfo {
  game: string;
  id: string;
  name: string;
  details: {
    /** The version in use; `null` while it is not installed. */
    in_use: string | null;
    origin: ComponentOrigin | null;
    installed_utc: string | null;
    /** The release in use before it, kept to go back to. */
    previous: string | null;
    /** The program in use. */
    program: string | null;
    folder: string;
    /** It has a key, so it is downloaded and updated on its own. */
    updatable: boolean;
    /** The key its releases are signed with, as minisign names it. */
    key_id: string | null;
    /** The address its releases are described at. */
    releases: string;
  };
  /**
   * What runs now, as the game says: the store's release (`downloaded`), a
   * copy an earlier launcher left that could not be taken over (`earlier`),
   * or a development build (`override`).
   */
  running: { source: "downloaded" | "earlier" | "override"; path: string } | null;
  /** Why nothing can run, when nothing can. */
  error: string | null;
}

export const componentApi = {
  installed: () => invoke<ComponentInfo[]>("components_installed"),
  check: (game: string, component: string) =>
    invoke<ComponentCheck>("component_check", { game, component }),
  /** Download release `tag` and check it, hearing its progress. */
  download: async (
    game: string,
    component: string,
    tag: string,
    onProgress: (downloaded: number, total: number | null) => void,
  ): Promise<void> => {
    const stop = await onEvent<{
      game: string;
      component: string;
      downloaded: number;
      total: number | null;
    }>("component-progress", (event) => {
      if (event.game === game && event.component === component) {
        onProgress(event.downloaded, event.total);
      }
    });
    try {
      await invoke<void>("component_download", { game, component, tag });
    } finally {
      stop();
    }
  },
  activate: (game: string, component: string, tag: string) =>
    invoke<void>("component_activate", { game, component, tag }),
  revert: (game: string, component: string) =>
    invoke<void>("component_revert", { game, component }),
  openFolder: (game: string, component: string) =>
    invoke<void>("component_open_folder", { game, component }),
};
