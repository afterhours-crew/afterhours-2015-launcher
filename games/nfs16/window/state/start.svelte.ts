// What this game does when the window opens: read its settings and server,
// follow a session that runs, and keep its records current.

import { untrack } from "svelte";
import { gameIcon } from "./gameicon.svelte";
import { isLive } from "./launchbar";
import { records } from "./records.svelte";
import { servers } from "./servers.svelte";
import { session } from "./session.svelte";

let started = false;

export function start(): void {
  if (started) return;
  started = true;
  void servers.load();
  // The hub and the Overview show the active save's REP and bank.
  void session.load().then(() => void records.loadProfile());
  $effect.root(() => {
    // A session that ends has changed the save and the session list.
    let wasRunning = false;
    $effect(() => {
      const running = session.running || isLive(session.status?.state);
      if (wasRunning && !running) untrack(() => void records.refreshAfterSession());
      wasRunning = running;
    });
    // The home shows the last session under the game's name.
    $effect(() => {
      if (records.canSessions) untrack(() => void records.loadSessions());
    });
    // An added game shows its executable's own icon on its tile.
    $effect(() => {
      if (session.settings.first_run_done && session.settings.game_dir && !gameIcon.url) {
        untrack(() => void gameIcon.load());
      }
    });
  });
}
