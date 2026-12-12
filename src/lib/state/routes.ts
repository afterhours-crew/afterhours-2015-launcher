// The window's screens and their addresses. Hash routes keep links working
// in the desktop window and in the browser preview. The launcher's own
// screens are `#/home`, `#/add`, `#/setup/<game>`, `#/settings/<page>`, `#/player` and
// `#/kit`; a game's are `#/games/<game>/<section>/<sub-page>`, where the
// sections and sub-pages are the game module's own (games/module.ts).

/** The launcher's own screens. */
export const LAUNCHER_VIEWS = ["home", "add", "setup", "settings", "player", "kit"] as const;
export type LauncherView = (typeof LAUNCHER_VIEWS)[number];
export type View = LauncherView | "game";

/** The pages of the launcher's Settings; the first is where it opens. */
export const SETTINGS_PAGES = ["general", "updates", "components", "about"] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

export const SETTINGS_LABELS: Record<SettingsPage, string> = {
  general: "General",
  updates: "Updates",
  components: "Components",
  about: "About",
};

export interface Route {
  view: View;
  /** The game of a game page or of a setup; else `null`. */
  game: string | null;
  /** A game's section, or the Settings page; else `null`. */
  section: string | null;
  /** The sub-page of a game's section that has some; else `null`. */
  sub: string | null;
}

/** What addresses need to know of a game: its sections and their sub-pages. */
export interface GameRoutes {
  id: string;
  sections: readonly { id: string; subs?: readonly { id: string }[] }[];
}

export const HOME: Route = { view: "home", game: null, section: null, sub: null };

function isLauncherView(text: string | undefined): text is LauncherView {
  return (LAUNCHER_VIEWS as readonly string[]).includes(text ?? "");
}

/** The Settings page to show: `wanted` if there is one, else the first. */
export function settingsPage(wanted: string | null | undefined): SettingsPage {
  return SETTINGS_PAGES.find((page) => page === wanted) ?? SETTINGS_PAGES[0];
}

/**
 * A game's page at `section` and `sub`: an unknown section opens the game's
 * first, an unknown sub-page the section's first.
 */
export function gameRoute(
  game: GameRoutes,
  section: string | null | undefined = null,
  sub: string | null | undefined = null,
): Route {
  const found = game.sections.find((s) => s.id === section) ?? game.sections[0];
  const subs = found?.subs ?? [];
  return {
    view: "game",
    game: game.id,
    section: found?.id ?? null,
    sub: subs.length > 0 ? (subs.find((s) => s.id === sub) ?? subs[0]!).id : null,
  };
}

/** Section names older addresses used. */
const RENAMED: Record<string, string> = {
  // The Server screen was called Host before it picked servers.
  host: "server",
};

/**
 * `#/games/<game>/profile/cars` → that game's Driver, Cars. An address from
 * before games had modules (`#/profile/cars`) opens the first game with
 * that section. Anything unknown is the home.
 */
export function parseRoute(hash: string, games: readonly GameRoutes[]): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [first, second, third, fourth] = parts;
  if (first === "games") {
    const game = games.find((g) => g.id === second);
    return game ? gameRoute(game, third, fourth) : HOME;
  }
  // The first run became a game's setup.
  if (first === "setup" || first === "first-run") {
    const game = games.find((g) => g.id === second) ?? games[0];
    return game ? { view: "setup", game: game.id, section: null, sub: null } : HOME;
  }
  if (first === "settings") {
    return { view: "settings", game: null, section: settingsPage(second), sub: null };
  }
  if (first === "player" && second === "games")
    return { view: "player", game: null, section: "games", sub: null };
  if (isLauncherView(first)) return { view: first, game: null, section: null, sub: null };
  const section = first ? (RENAMED[first] ?? first) : undefined;
  const owner = games.find((g) => g.sections.some((s) => s.id === section));
  return owner ? gameRoute(owner, section, second) : HOME;
}

export function formatRoute(route: Route): string {
  switch (route.view) {
    case "game":
      return `#/${["games", route.game, route.section, route.sub].filter(Boolean).join("/")}`;
    case "setup":
      return route.game ? `#/setup/${route.game}` : "#/setup";
    case "player":
      return route.section === "games" ? "#/player/games" : "#/player";
    case "settings":
      return `#/settings/${settingsPage(route.section)}`;
    default:
      return `#/${route.view}`;
  }
}
