// Need for Speed (2015): everything the launcher shows and does for this
// game. `game` is the module the launcher's registry imports
// (src/lib/games/registry.ts, docs/GAME-MODULES.md); nothing outside this
// folder is needed to add or remove the game.

import type { GameModule, Gate } from "$lib/games/module";
import AboutRows from "./AboutRows.svelte";
import Hub from "./Hub.svelte";
import Notices from "./Notices.svelte";
import Prompts from "./Prompts.svelte";
import SettingsRows from "./SettingsRows.svelte";
import Setup from "./Setup.svelte";
import { ART, BLURB, COVER, FACTS, NAME, PLACE, SHORT, TINT } from "./about";
import { api } from "./api/tauri";
import { ID } from "./nav";
import { SECTIONS } from "./sections";
import { lastSession } from "./state/garage";
import { gameIcon } from "./state/gameicon.svelte";
import { launch } from "./state/launch.svelte";
import { current, records } from "./state/records.svelte";
import { session } from "./state/session.svelte";
import { start } from "./state/start.svelte";
import { installGate } from "./state/updategate";

async function gate(): Promise<Gate> {
  try {
    return installGate(await api.sessionActivity());
  } catch (e) {
    const why = String(e instanceof Error ? e.message : e);
    return {
      allowed: false,
      reason: "unverified-session",
      message: `The update waits: could not check for a running session (${why}).`,
    };
  }
}

export const game: GameModule = {
  id: ID,
  name: NAME,
  short: SHORT,
  place: PLACE,
  blurb: BLURB,
  facts: FACTS,
  tint: TINT,
  art: ART,
  cover: COVER,
  sections: SECTIONS,

  get added() {
    return session.settings.first_run_done;
  },
  get installed() {
    return session.settings.game_dir !== null;
  },
  get icon() {
    return gameIcon.url;
  },
  get play() {
    return launch.button;
  },
  // Under the game's name on the home: the server, the driver's REP level
  // and how the last session went.
  get stats() {
    const profile = current(records.profile);
    const sessions = current(records.sessions)?.sessions ?? null;
    const last = lastSession(session.status, sessions, new Date());
    const line = launch.model.stateLine;
    return [
      { label: "Server", value: line.split(" · ")[0] ?? line },
      { label: "REP level", value: String(profile?.reputation?.level ?? "–") },
      { label: last?.title ?? "Last session", value: last?.state ?? "None yet" },
    ];
  },

  Hub,
  Setup,
  Notices,
  Prompts,
  Settings: SettingsRows,
  About: AboutRows,

  // Its server, as games/games.json lists it.
  components: [{ id: "server", version: () => session.serverTag }],

  start,
  updates: {
    serverTag: () => session.serverTag,
    gate,
    backup: (from, to) => api.backupSaves(from, to),
  },
};
