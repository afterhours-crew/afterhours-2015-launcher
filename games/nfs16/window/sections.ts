// The sections of this game's page, in its side menu, each with its screen.
// Driver and Logs have pages of their own (tabs across the top).

import type { GameSection } from "$lib/games/module";
import { LOGS_PAGES, PAGE_LABELS, PROFILE_PAGES, type Section } from "./nav";
import GameFiles from "./views/GameFiles.svelte";
import Garage from "./views/Garage.svelte";
import Logs from "./views/Logs.svelte";
import Mods from "./views/Mods.svelte";
import Profile from "./views/Profile.svelte";
import Server from "./views/Server.svelte";
import World from "./views/World.svelte";

const pages = (ids: readonly (keyof typeof PAGE_LABELS)[]) =>
  ids.map((id) => ({ id, label: PAGE_LABELS[id] }));

export const SECTIONS: readonly (GameSection & { id: Section })[] = [
  { id: "garage", label: "Overview", screen: Garage },
  { id: "profile", label: "Driver", screen: Profile, subs: pages(PROFILE_PAGES) },
  { id: "world", label: "World", screen: World },
  { id: "mods", label: "Mods", screen: Mods },
  { id: "server", label: "Server", screen: Server },
  { id: "logs", label: "Logs", screen: Logs, subs: pages(LOGS_PAGES) },
  { id: "files", label: "Game files", screen: GameFiles },
];
