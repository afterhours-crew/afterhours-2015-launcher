// Play for this game: what its one button says and does right now, from the
// session, the server in use and the launcher's updater. The hub, the game's
// page and the launcher's home all show this one model.

import { inTauri } from "$lib/api/tauri";
import type { PlayModel } from "$lib/games/module";
import { updater } from "$lib/state/updater.svelte";
import { hasCapability } from "./capabilities";
import {
  detectPlatform,
  launchBarModel,
  type LaunchBarModel,
  type Platform,
  type PlayAction,
} from "./launchbar";
import { preparationLine } from "./preparation";
import { entryAddress, inUseEntry } from "./serverpicker";
import { servers } from "./servers.svelte";
import { session } from "./session.svelte";

export const platform: Platform = detectPlatform(
  typeof navigator === "undefined" ? "" : navigator.userAgent,
);

class Launch {
  /** The server picked on Server, when it is not this PC's own. */
  inUse = $derived(inUseEntry(servers.list));

  model: LaunchBarModel = $derived(
    launchBarModel({
      platform,
      serverReady: session.serverReady || !inTauri,
      updating: updater.holdsPlay,
      gameChosen: session.settings.game_dir !== null || !inTauri,
      status: session.status,
      // Restart with game holds Play between stopping and starting again.
      running: session.running || session.restarting,
      canPlay: hasCapability(session.info?.server, "play"),
      preparation:
        session.running && !session.adopted && !this.inUse
          ? preparationLine(session.console)
          : null,
      server: this.inUse ? { name: this.inUse.name, address: entryAddress(this.inUse) } : null,
    }),
  );

  run(action: PlayAction): void {
    switch (action) {
      case "stop":
        void session.stop();
        break;
      case "play":
        void session.play();
        break;
      case "restart":
        void session.restartWithGame();
        break;
      default:
        void session.start(action);
    }
  }

  /** Press the button: whatever it offers now, if anything. */
  play(): void {
    const { action, disabled } = this.model.play;
    if (action && !disabled) this.run(action);
  }

  /** The button as the launcher's shell shows it. */
  get button(): PlayModel {
    const play = this.model.play;
    return {
      label: play.label,
      disabled: !play.action || play.disabled,
      busy: play.busy,
      reason: play.reason ?? play.hint ?? null,
      live: play.action === "stop",
      run: () => this.play(),
    };
  }
}

export const launch = new Launch();
