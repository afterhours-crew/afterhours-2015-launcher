// The launcher's own state: its settings (how updates are handled, how often
// it has been opened) and what it knows about its build and this PC. A
// game's state is in its module.

import { api, inTauri } from "$lib/api/tauri";
import { emptyLauncherSettings, type LauncherInfo, type LauncherSettings } from "$lib/api/types";
import { previewFlag, sampleMode } from "./preview";
import { shouldNudge } from "./support";

function message(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

export class Launcher {
  settings = $state<LauncherSettings>(emptyLauncherSettings());
  info = $state<LauncherInfo | null>(null);
  loaded = $state(false);
  error = $state<string | null>(null);
  /**
   * A game's overview shows the support line this open (support.ts decides:
   * not the first few opens, then at most once a fortnight).
   */
  supportNudge = $state(false);

  async load(): Promise<void> {
    if (!inTauri) {
      if (sampleMode) {
        this.info = {
          launcher_version: "0.1.0",
          // `&noinstall`: a copy from the no-install ZIP.
          updater: { endpoint: null, configured: false, portable: previewFlag("noinstall") },
          debug_build: true,
          user_name: "Driver",
        };
        // `?sample&nudge`: the occasional support line.
        this.supportNudge = previewFlag("nudge");
      }
      this.loaded = true;
      return;
    }
    try {
      this.settings = await api.getSettings();
      this.info = await api.appInfo();
      this.error = null;
    } catch (e) {
      this.error = message(e);
    } finally {
      this.loaded = true;
    }
  }

  async save(patch: Partial<LauncherSettings>): Promise<void> {
    if (!inTauri) {
      // The browser preview keeps settings for this page only.
      this.settings = { ...this.settings, ...patch };
      return;
    }
    this.settings = await api.saveSettings({ ...this.settings, ...patch });
  }

  /**
   * One more open of the window, once a game has been added, and whether
   * this one shows the support line; a showing is stamped so the next comes
   * a fortnight later.
   */
  async countOpen(): Promise<void> {
    if (!inTauri) return;
    const launches = (this.settings.launches ?? 0) + 1;
    const now = new Date();
    const nudge = shouldNudge(launches, this.settings.support_shown_utc ?? null, now);
    try {
      await this.save({
        launches,
        ...(nudge ? { support_shown_utc: now.toISOString() } : {}),
      });
      this.supportNudge = nudge;
    } catch (e) {
      this.error = message(e);
    }
  }

  /** Close the support line for this open; it stays away until its next turn. */
  dismissNudge(): void {
    this.supportNudge = false;
  }
}

export const launcher = new Launcher();
