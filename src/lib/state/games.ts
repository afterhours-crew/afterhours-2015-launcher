// The console home's games. The launcher starts with none: the player adds a
// game from the supported list, its setup gets everything it needs, and
// only then does it get a tile on the rail. Need for Speed (2015) is the one
// supported game today. Pure functions: the words on screen are tested
// without a window.

import type { Dot, LaunchBarModel, PlayAction } from "./launchbar";
import type { View } from "./routes";

/** Where an added game stands on this PC. */
export type GameState = "ready" | "update" | "missing";

export interface Game {
  id: string;
  name: string;
  /** Letters on the tile until the game's own icon is read; never a logo. */
  short: string;
  /** The game's world, under its name. */
  place: string;
  /** One line for the supported-games list. */
  blurb: string;
  /** The game's colour as "r,g,b": tile and backdrop glow. */
  tint: string;
  /** Backdrop art: the garage photo, or none (a tinted floor). */
  art: "garage" | null;
}

export const NFS16: Game = {
  id: "nfs16",
  name: "Need for Speed (2015)",
  short: "NFS",
  place: "Ventura Bay",
  blurb: "Ventura Bay on your own server: free roam, the story, your garage and saves.",
  tint: "27,163,230",
  art: "garage",
};

/** Every game Afterhours can set up, in the order the list shows them. */
export const SUPPORTED: readonly Game[] = [NFS16];

export function supportedGame(id: string): Game | null {
  return SUPPORTED.find((game) => game.id === id) ?? null;
}

/** A tile after the games on the home's row. */
export type RailEnd = "add" | "settings";

/**
 * The tiles after the games: Add while a supported game is still to be
 * added, then the launcher's Settings.
 */
export function railEnds(added: number): RailEnd[] {
  return added < SUPPORTED.length ? ["add", "settings"] : ["settings"];
}

/** The rail's games: the supported ones the player has added, in list order. */
export function addedGames(added: ReadonlySet<string>): Game[] {
  return SUPPORTED.filter((game) => added.has(game.id));
}

export const STATE_WORDS: Record<GameState, string> = {
  ready: "Ready",
  update: "Update needed",
  missing: "Game folder not found",
};

/** An added game's state, from the session and the updater. */
export function gameState(input: { gameChosen: boolean; updating: boolean }): GameState {
  if (!input.gameChosen) return "missing";
  if (input.updating) return "update";
  return "ready";
}

/** The hero's one button: Play, or what stands between the player and Play. */
export type HeroAction = { kind: "play"; action: PlayAction | null } | { kind: "go"; view: View };

export interface Hero {
  kicker: string;
  dot: Dot | "off";
  title: string;
  body: string;
  meta: string;
  primary: {
    label: string;
    action: HeroAction;
    disabled: boolean;
    /** Tooltip: why it is disabled, or what pressing it does. */
    title: string | null;
    busy: boolean;
    /** Blue Play, or the plain light button for everything else. */
    accent: boolean;
  };
}

/** The home with no games yet: one button, to the supported list. */
export const EMPTY_HERO: Hero = {
  kicker: "No games yet",
  dot: null,
  title: "Add your first game",
  body: "Pick a game Afterhours supports. Its setup finds the game, checks the files and makes your driver.",
  meta: "",
  primary: {
    label: "Add a game",
    action: { kind: "go", view: "add" },
    disabled: false,
    title: null,
    busy: false,
    accent: true,
  },
};

/** The big title area for the selected game. */
export function heroFor(game: Game, state: GameState, launch: LaunchBarModel | null): Hero {
  if (state === "missing") {
    return {
      kicker: STATE_WORDS.missing,
      dot: "off",
      title: game.name,
      body: "The game is no longer where it was set up. Run its setup again to point to it.",
      meta: "",
      primary: {
        label: "Set up again",
        action: { kind: "go", view: "setup" },
        disabled: false,
        title: null,
        busy: false,
        accent: false,
      },
    };
  }
  const play = launch?.play;
  return {
    kicker: launch?.stateLine ?? STATE_WORDS[state],
    dot: launch?.dot ?? (state === "update" ? "warn" : "ready"),
    title: game.name,
    body: `${game.place} on your own server. It starts with the game and keeps your save.`,
    meta: launch?.summary ?? "",
    primary: {
      label: play?.label ?? "Play",
      action: { kind: "play", action: play?.action ?? null },
      disabled: play?.disabled ?? true,
      title: play?.reason ?? play?.hint ?? null,
      busy: play?.busy ?? false,
      accent: true,
    },
  };
}

/** A "Right now" card under the hero; pressing it opens `go`. */
export interface Card {
  kicker: string;
  title: string;
  sub: string;
  dot: Dot | "off";
  go: View;
}

export interface CardInput {
  serverLine: string;
  serverDot: Dot;
  serverSummary: string;
  level: number | null;
  bank: string | null;
  cars: number | null;
  last: { title: string; state: string; when: string | null } | null;
}

/** Need for Speed's cards, from the session and the active save. */
export function nfsCards(input: CardInput): Card[] {
  // "Server stopped · Play will start it": the state is the title, the rest
  // goes under it.
  const [state, ...rest] = input.serverLine.split(" · ");
  return [
    {
      kicker: "Server",
      title: state ?? input.serverLine,
      sub: rest.length > 0 ? rest.join(" · ") : input.serverSummary,
      dot: input.serverDot,
      go: "server",
    },
    {
      kicker: "REP level",
      title: input.level === null ? "No save yet" : String(input.level),
      sub:
        input.cars === null
          ? "From your active save"
          : `${input.cars} ${input.cars === 1 ? "car" : "cars"} in your garage`,
      dot: "info",
      go: "profile",
    },
    {
      kicker: "Bank",
      title: input.bank ?? "No save yet",
      sub: "From your active save",
      dot: "warn",
      go: "profile",
    },
    {
      kicker: input.last?.title ?? "Last session",
      title: input.last?.state ?? "No sessions yet",
      sub: input.last?.when ?? "Press Play to start one",
      dot: input.last ? "ready" : null,
      go: "logs",
    },
  ];
}

/**
 * Arrow keys on a row of tiles: the next tile's index, or `null` to ignore
 * the key.
 */
export function railStep(index: number, key: string, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight":
      return Math.min(index + 1, count - 1);
    case "ArrowLeft":
      return Math.max(index - 1, 0);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/** Picture bytes from the game executable: PNG when they say so, else `.ico`. */
export function iconMime(bytes: Uint8Array): string {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return png.every((b, i) => bytes[i] === b) ? "image/png" : "image/x-icon";
}

export const DOT_COLORS: Record<Exclude<Hero["dot"], null>, string> = {
  ready: "var(--status-ready)",
  warn: "var(--status-warn)",
  info: "var(--status-info)",
  off: "var(--ink-faint)",
};
