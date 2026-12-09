// The console home's games. Afterhours runs one game today, Need for Speed
// (2015); the home, the rail and the library are built for several, so a
// second game slots in without another redesign. The browser preview's
// sample mode adds example games so the multi-game layout can be looked at.
// Pure functions: the words on screen are tested without a window.

import type { Dot, LaunchBarModel, PlayAction } from "./launchbar";
import type { View } from "./routes";

/** Where a game stands on this PC. */
export type GameState = "ready" | "update" | "missing" | "coming";

export interface Game {
  id: string;
  name: string;
  /** Two or three letters on the tile; never a logo. */
  short: string;
  /** The game's world, under its name. */
  place: string;
  /** The game's colour as "r,g,b": the tile and the backdrop glow. */
  tint: string;
  /** Backdrop art: the garage photo, or none (a tinted floor). */
  art: "garage" | null;
  /** Example games only: their fixed state in the sample preview. */
  example?: GameState;
}

export const NFS16: Game = {
  id: "nfs16",
  name: "Need for Speed (2015)",
  short: "NFS",
  place: "Ventura Bay",
  tint: "27,163,230",
  art: "garage",
};

/** Sample preview only: one example per state the home has to show. */
export const EXAMPLE_GAMES: Game[] = [
  {
    id: "example-update",
    name: "Example game A",
    short: "A",
    place: "Example world",
    tint: "255,122,26",
    art: null,
    example: "update",
  },
  {
    id: "example-missing",
    name: "Example game B",
    short: "B",
    place: "Example world",
    tint: "61,214,140",
    art: null,
    example: "missing",
  },
  {
    id: "example-coming",
    name: "Example game C",
    short: "C",
    place: "Example world",
    tint: "169,130,255",
    art: null,
    example: "coming",
  },
];

export function gameList(sample: boolean): Game[] {
  return sample ? [NFS16, ...EXAMPLE_GAMES] : [NFS16];
}

export const STATE_WORDS: Record<GameState, string> = {
  ready: "Ready",
  update: "Update needed",
  missing: "Not found on this PC",
  coming: "Coming in a future update",
};

/** A game's state; Need for Speed's comes from the session and the updater. */
export function gameState(
  game: Game,
  input: { gameChosen: boolean; updating: boolean },
): GameState {
  if (game.example) return game.example;
  if (!input.gameChosen) return "missing";
  if (input.updating) return "update";
  return "ready";
}

/** The hero's one button: Play, or what stands between the player and Play. */
export type HeroAction =
  { kind: "play"; action: PlayAction | null } | { kind: "go"; view: View } | { kind: "none" };

export interface Hero {
  kicker: string;
  dot: Dot | "off" | "soon";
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

/** The big title area for the selected game. */
export function heroFor(game: Game, state: GameState, launch: LaunchBarModel | null): Hero {
  if (game.example) return exampleHero(state);
  if (state === "missing") {
    return {
      kicker: STATE_WORDS.missing,
      dot: "off",
      body: "Afterhours cannot find the game. Point it to the folder the game is installed in.",
      meta: "Settings → General",
      primary: {
        label: "Choose game folder",
        action: { kind: "go", view: "settings" },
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

function exampleHero(state: GameState): Hero {
  const none: HeroAction = { kind: "none" };
  const example = "Example game in the sample preview";
  switch (state) {
    case "update":
      return {
        kicker: STATE_WORDS.update,
        dot: "warn",
        body: "A new server build is ready for this game. Update before you play: your save carries over.",
        meta: "Example: no download",
        primary: {
          label: "Update server",
          action: none,
          disabled: true,
          title: example,
          busy: false,
          accent: false,
        },
      };
    case "missing":
      return {
        kicker: STATE_WORDS.missing,
        dot: "off",
        body: "Afterhours supports this game but cannot find it. Point it to where it is installed.",
        meta: "Example: nothing to find",
        primary: {
          label: "Locate game folder",
          action: none,
          disabled: true,
          title: example,
          busy: false,
          accent: false,
        },
      };
    case "coming":
      return {
        kicker: STATE_WORDS.coming,
        dot: "soon",
        body: "Server support for this game is being built. It shows here so you know it is planned.",
        meta: "Not playable yet",
        primary: {
          label: "Not playable yet",
          action: none,
          disabled: true,
          title: example,
          busy: false,
          accent: false,
        },
      };
    default:
      return {
        kicker: STATE_WORDS.ready,
        dot: "ready",
        body: "An example game that is ready to play.",
        meta: "Example",
        primary: {
          label: "Play",
          action: none,
          disabled: true,
          title: example,
          busy: false,
          accent: true,
        },
      };
  }
}

/** A "Right now" card under the hero; pressing it opens `go`. */
export interface Card {
  kicker: string;
  title: string;
  sub: string;
  dot: Dot | "off" | "soon";
  go: View | null;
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

export function exampleCards(state: GameState): Card[] {
  const soon = state === "coming";
  return [
    {
      kicker: "Server",
      title: soon ? "In progress" : "Example",
      sub: "Sample preview",
      dot: soon ? "soon" : "off",
      go: null,
    },
    {
      kicker: "Game files",
      title: state === "missing" ? "Not found" : "Example",
      sub: "Sample preview",
      dot: state === "missing" ? "off" : "ready",
      go: null,
    },
    { kicker: "Save", title: "Example", sub: "Sample preview", dot: "off", go: null },
    {
      kicker: "Progress",
      title: soon ? "Planned" : "Example",
      sub: "Sample preview",
      dot: soon ? "soon" : "off",
      go: null,
    },
  ];
}

/** Arrow keys on the rail: the next tile's index, or `null` to ignore the key. */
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

export type LibraryFilter = "all" | GameState;

export const LIBRARY_FILTERS: { id: LibraryFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready" },
  { id: "update", label: "Needs an update" },
  { id: "missing", label: "Not found" },
  { id: "coming", label: "Coming" },
];

/** The library's grid under a filter. */
export function filterGames<T extends { state: GameState }>(
  games: T[],
  filter: LibraryFilter,
): T[] {
  return filter === "all" ? games : games.filter((g) => g.state === filter);
}

/** Colours for the dots the home uses beyond the launch bar's three. */
export const DOT_COLORS: Record<Exclude<Hero["dot"], null>, string> = {
  ready: "var(--status-ready)",
  warn: "var(--status-warn)",
  info: "var(--status-info)",
  off: "var(--ink-faint)",
  soon: "var(--upcoming-ink)",
};
