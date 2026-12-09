// The window's screens and their addresses. Hash routes (`#/profile/cars`,
// `#/logs/viewer`, `#/settings/about`) keep links working in the desktop window and in the
// browser preview.

import type { Feature } from "./capabilities";

export const VIEWS = [
  "home",
  "add",
  "setup",
  "garage",
  "profile",
  "world",
  "map",
  "server",
  "logs",
  "files",
  "settings",
  "kit",
] as const;
export type View = (typeof VIEWS)[number];

/** Views with sub-views; the first one is where the view opens. */
export const SECTIONS = {
  profile: ["overview", "cars", "story", "save-data", "edit-driver"],
  logs: ["sessions", "viewer", "connections"],
  settings: ["general", "updates", "about"],
} as const;
export type ProfileSection = (typeof SECTIONS.profile)[number];
export type LogsSection = (typeof SECTIONS.logs)[number];
export type SettingsSection = (typeof SECTIONS.settings)[number];
export type Section = ProfileSection | LogsSection | SettingsSection;
type Sectioned = keyof typeof SECTIONS;

export interface Route {
  view: View;
  /** Profile, Logs and Settings only. */
  section: Section | null;
}

export interface NavItem {
  id: View;
  label: string;
  /** The screen needs this feature; without it the tab carries the clock mark. */
  feature?: Feature;
  /** The screen is coming in a future update: its tab carries the clock mark. */
  upcoming?: boolean;
}

/**
 * The console home, the supported-games list, a game's setup and Settings
 * belong to the launcher; every other view is a tab of an added game.
 */
export const LAUNCHER_VIEWS: ReadonlySet<View> = new Set<View>([
  "home",
  "add",
  "setup",
  "settings",
  "kit",
]);

/**
 * The sections of a game's page, in its side menu: everything that belongs to
 * the game (its driver, world, server, logs and files). Settings belongs to
 * the launcher.
 */
export const NAV: NavItem[] = [
  { id: "garage", label: "Overview" },
  { id: "profile", label: "Driver" },
  { id: "world", label: "World" },
  { id: "map", label: "Map", feature: "map" },
  { id: "server", label: "Server" },
  { id: "logs", label: "Logs" },
  { id: "files", label: "Game files" },
];

/** The tabs, each marked as coming while `ready` says its feature is not there. */
export function navItems(ready: (feature: Feature) => boolean): NavItem[] {
  return NAV.map((item) =>
    item.feature && !ready(item.feature) ? { ...item, upcoming: true } : item,
  );
}

export const SECTION_LABELS: Record<Section, string> = {
  overview: "Overview",
  cars: "Cars",
  story: "Story",
  "save-data": "Save data",
  "edit-driver": "Edit driver",
  sessions: "Sessions",
  viewer: "Log viewer",
  connections: "Connections",
  general: "General",
  updates: "Updates",
  about: "About",
};

export const HOME: Route = { view: "home", section: null };

function isView(text: string | undefined): text is View {
  return (VIEWS as readonly string[]).includes(text ?? "");
}

function hasSections(view: View): view is Sectioned {
  return view in SECTIONS;
}

/** The section to show for `view`: `wanted` if it belongs there, else the first. */
export function sectionFor(view: View, wanted: string | null | undefined): Section | null {
  if (!hasSections(view)) return null;
  const sections: readonly Section[] = SECTIONS[view];
  return sections.find((s) => s === wanted) ?? sections[0]!;
}

/** `#/settings/updates` → settings, updates. Anything unknown is the console home. */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  // The first run became the game's setup.
  if (parts[0] === "first-run") return { view: "setup", section: null };
  // The Server screen was called Host before it picked servers.
  if (parts[0] === "host") parts[0] = "server";
  if (!isView(parts[0])) return HOME;
  return { view: parts[0], section: sectionFor(parts[0], parts[1]) };
}

export function formatRoute(route: Route): string {
  const section = sectionFor(route.view, route.section);
  return section ? `#/${route.view}/${section}` : `#/${route.view}`;
}
