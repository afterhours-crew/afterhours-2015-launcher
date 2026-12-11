// The game's mods report (src-tauri/src/mods.rs), or the made-up one in the
// browser preview's sample mode. Shared by Mods and the game hub.

import { api } from "../api/tauri";
import type { ModsReport } from "../api/types";
import { sampleMode } from "$lib/state/preview";
import { loadSample } from "./preview";

export async function fetchMods(): Promise<ModsReport> {
  if (sampleMode && loadSample) {
    // `&nofrosty` and `&nopacks` show the page before its setup is done.
    const query = new URLSearchParams(window.location.search);
    const sample = (await loadSample()).SAMPLE_MODS;
    return {
      ...sample,
      library: query.has("nofrosty") ? null : sample.library,
      packs: query.has("nopacks") ? [] : sample.packs,
    };
  }
  return api.gameMods();
}
