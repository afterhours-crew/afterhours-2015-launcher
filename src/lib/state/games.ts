// The console home's games. The launcher starts with none: the player adds a
// game from the supported list, its setup gets everything it needs, and
// only then does it get a tile on the rail. The supported games are the
// modules in the registry (games/registry.ts); nothing here knows one by
// name. Pure functions: the words on screen are tested without a window.

import type { GameModule } from "$lib/games/module";

/** Where an added game stands on this PC. */
export type GameState = "ready" | "update" | "missing";

/** A game as the home and its page show it: the module and where it stands. */
export type ShownGame = GameModule & { state: GameState };

/** A tile after the games on the home's row. */
export type RailEnd = "add" | "settings";

/**
 * The tiles after the games: Add while a supported game is still to be
 * added, then the launcher's Settings.
 */
export function railEnds(added: number, supported: number): RailEnd[] {
  return added < supported ? ["add", "settings"] : ["settings"];
}

export const STATE_WORDS: Record<GameState, string> = {
  ready: "Ready",
  update: "Update needed",
  missing: "Game folder not found",
};

/** An added game's state, from the game and the updater. */
export function gameState(input: { gameChosen: boolean; updating: boolean }): GameState {
  if (!input.gameChosen) return "missing";
  if (input.updating) return "update";
  return "ready";
}

/** The home with no games yet. */
export const EMPTY_HOME = {
  title: "Add your first game",
  body: "Pick a game Afterhours supports. Its setup finds the game, checks the files and makes your driver.",
};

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
