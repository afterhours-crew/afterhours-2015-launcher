// The launcher's own bridge to its backend (src-tauri/src) and to the Tauri
// plugins the window uses. A game's commands live in its backend plugin and
// are called through `gameInvoke` from the game's own module
// (games/<id>/window/api). Outside Tauri (plain `vite dev` in a browser)
// every call rejects with a clear message, so the shell still renders for
// styling work.

import type { LauncherInfo, LauncherSettings } from "./types";

type Invoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const NEEDS_WINDOW = "This action needs the desktop window; run `pnpm tauri dev`.";

export async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!inTauri) throw new Error(NEEDS_WINDOW);
  const core = await import("@tauri-apps/api/core");
  return (core.invoke as Invoke)<T>(command, args);
}

/** A game's backend commands: its plugin is named after its id. */
export function gameInvoke(game: string): typeof invoke {
  return (command, args) => invoke(`plugin:${game}|${command}`, args);
}

export type Unlisten = () => void;

/** Listen for an event the backend sends; nothing arrives outside Tauri. */
export async function onEvent<T>(name: string, handler: (payload: T) => void): Promise<Unlisten> {
  if (!inTauri) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<T>(name, (event) => handler(event.payload));
}

export const api = {
  /** The launcher's own settings; each game keeps its own. */
  getSettings: () => invoke<LauncherSettings>("launcher_settings"),
  saveSettings: (settings: LauncherSettings) =>
    invoke<LauncherSettings>("save_launcher_settings", { settings }),
  appInfo: () => invoke<LauncherInfo>("app_info"),
};

export async function pickFolder(title: string): Promise<string | null> {
  if (!inTauri) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const chosen = await open({ directory: true, multiple: false, title });
  return typeof chosen === "string" ? chosen : null;
}

/** Open a GitHub page of this project in the browser (scoped in capabilities). */
export async function openUrl(url: string): Promise<void> {
  if (!inTauri) {
    window.open(url, "_blank", "noopener");
    return;
  }
  const { openUrl: open } = await import("@tauri-apps/plugin-opener");
  await open(url);
}

/**
 * Open a component release's page: one a check found, which the launcher
 * opens itself (`open_release_page`), so the window holds no list of hosts.
 */
export async function openReleasePage(url: string): Promise<void> {
  if (!inTauri) {
    window.open(url, "_blank", "noopener");
    return;
  }
  await invoke("open_release_page", { url });
}

export async function windowControl(
  action: "minimize" | "close" | "toggleMaximize",
): Promise<void> {
  if (!inTauri) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const current = getCurrentWindow();
  if (action === "minimize") await current.minimize();
  else if (action === "close") await current.close();
  else await current.toggleMaximize();
}

/**
 * Calls `change` with whether the window is maximized, now and after every
 * resize (the Maximize button, a double click on the header, Windows Snap),
 * so the middle window button can show Restore.
 */
export async function onMaximizedChange(change: (maximized: boolean) => void): Promise<Unlisten> {
  if (!inTauri) return () => {};
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const current = getCurrentWindow();
  change(await current.isMaximized());
  return current.onResized(async () => change(await current.isMaximized()));
}

/** An update the plugin found, reduced to what the window uses. */
export interface FoundUpdate {
  version: string;
  currentVersion: string;
  date: string | null;
  notes: string;
  rawJson: Record<string, unknown>;
  /** Download and verify the installer; nothing changes yet. */
  download: (onProgress: (downloaded: number, total: number | null) => void) => Promise<void>;
  /** Install what was downloaded. On Windows the installer closes and restarts the app. */
  install: () => Promise<void>;
  close: () => Promise<void>;
}

/** Ask the update endpoint, bounded by `timeoutMs`. `null` when there is nothing newer. */
export async function checkForUpdate(timeoutMs: number): Promise<FoundUpdate | null> {
  if (!inTauri) throw new Error(NEEDS_WINDOW);
  const { check } = await import("@tauri-apps/plugin-updater");
  const deadline = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("The update check timed out.")), timeoutMs + 2_000),
  );
  const update = await Promise.race([check({ timeout: timeoutMs }), deadline]);
  if (!update) return null;
  return {
    version: update.version,
    currentVersion: update.currentVersion,
    date: update.date ?? null,
    notes: update.body ?? "",
    rawJson: update.rawJson,
    download: async (onProgress) => {
      let downloaded = 0;
      let total: number | null = null;
      await update.download((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? null;
        if (event.event === "Progress") downloaded += event.data.chunkLength;
        onProgress(downloaded, total);
      });
    },
    install: async () => {
      await update.install();
      // Windows exits inside install; elsewhere the new version needs a restart.
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    },
    close: () => update.close(),
  };
}
