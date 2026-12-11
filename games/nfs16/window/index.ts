// Need for Speed (2015): everything the launcher shows and does for this
// game. `game` is the module the launcher's registry imports
// (src/lib/games/registry.ts, docs/GAME-MODULES.md); nothing outside this
// folder is needed to add or remove the game.

import type { ComponentInfo, GameModule, Gate } from "$lib/games/module";
import { sampleMode } from "$lib/state/preview";
import AboutRows from "./AboutRows.svelte";
import Hub from "./Hub.svelte";
import Notices from "./Notices.svelte";
import Prompts from "./Prompts.svelte";
import ServerDetails from "./ServerDetails.svelte";
import Setup from "./Setup.svelte";
import { ART, BLURB, COVER, FACTS, NAME, PLACE, SHORT, TINT } from "./about";
import { api, onComponentProgress } from "./api/tauri";
import { ID } from "./nav";
import { SECTIONS } from "./sections";
import { lastSession } from "./state/garage";
import { gameIcon } from "./state/gameicon.svelte";
import { launch } from "./state/launch.svelte";
import { current, records } from "./state/records.svelte";
import { session } from "./state/session.svelte";
import { start } from "./state/start.svelte";
import { isLive } from "./state/launchbar";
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

/**
 * Before the server is replaced by an update of its own: never under a game;
 * a server that only hosts (the launcher starts it when it opens) is stopped
 * first, and `settle` starts it again.
 */
async function prepare(): Promise<Gate> {
  const status = session.status;
  if (isLive(status?.state) && status?.game_running) {
    return {
      allowed: false,
      reason: "in-game",
      message: "The update waits: a game is running. It installs once you stop playing.",
    };
  }
  if (!(await session.stopForUpdate())) {
    return {
      allowed: false,
      reason: "unverified-session",
      message: `The update waits: the server did not stop${session.error ? ` (${session.error})` : " in time"}.`,
    };
  }
  return gate();
}

/** After the server was replaced or put back: read it again and host again. */
async function settle(): Promise<string | null> {
  await session.refreshInfo();
  const problem = session.info?.server.error ?? null;
  await session.refreshServer();
  return problem;
}

/** The browser preview's server: taken over from v0.5.0, then updated. */
const SAMPLE_SERVER: ComponentInfo = {
  details: {
    in_use: "v0.5.1",
    origin: "downloaded",
    installed_utc: "2026-12-11T09:30:00Z",
    previous: "v0.5.0",
    program:
      "C:\\Users\\Driver\\AppData\\Local\\Afterhours Launcher\\games\\nfs16\\server\\v0.5.1\\Afterhours2015Server.exe",
    folder: "C:\\Users\\Driver\\AppData\\Local\\Afterhours Launcher\\games\\nfs16\\server",
    updatable: true,
    key_id: "7B0BCAB0C98BA6E3",
    releases: "https://api.github.com/repos/afterhours-crew/afterhours-2015/releases/latest",
  },
  running: { source: "downloaded", path: "" },
  error: null,
};

async function downloadServer(
  tag: string,
  onProgress: (downloaded: number, total: number | null) => void,
): Promise<void> {
  const stop = await onComponentProgress("server", onProgress);
  try {
    await api.componentDownload(tag);
  } finally {
    stop();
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
  About: AboutRows,

  // Its server, as games/games.json lists it.
  components: [
    {
      id: "server",
      version: () => session.serverInUse,
      check: () => api.componentCheck(),
      download: downloadServer,
      activate: (tag) => api.componentActivate(tag),
      revert: () => api.componentRevert(),
      info: () => (sampleMode ? Promise.resolve(SAMPLE_SERVER) : api.componentInfo()),
      openFolder: () => api.componentOpenFolder(),
      Details: ServerDetails,
    },
  ],

  start,
  updates: {
    serverTag: () => session.serverTag,
    gate,
    backup: (from, to) => api.backupSaves(from, to),
    prepare,
    settle,
  },
};
