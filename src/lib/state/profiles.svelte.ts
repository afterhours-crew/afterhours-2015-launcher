import { inTauri, invoke } from "$lib/api/tauri";
import { emptyProfiles, type Profiles } from "./profiles";
import { sampleMode } from "./preview";

const previewKey = "afterhours.preview.profiles";
class ProfileLibrary {
  data = $state<Profiles>(emptyProfiles());
  loaded = $state(false);
  error = $state("");
  needsRestart = $state(false);

  get active() {
    return this.data.people.find((person) => person.id === this.data.active);
  }

  async load() {
    this.error = "";
    try {
      if (inTauri) this.data = await invoke<Profiles>("launcher_profiles");
      else {
        const stored = sessionStorage.getItem(previewKey);
        this.data = stored
          ? JSON.parse(stored)
          : sampleMode
            ? { revision: 1, active: 1, people: [{ id: 1, name: "Player", picture: "crew" }] }
            : emptyProfiles();
      }
      this.loaded = true;
    } catch (e) {
      this.error = String(e);
    }
  }

  async save(next: Profiles) {
    if (inTauri) {
      this.needsRestart = await invoke<boolean>("save_launcher_profiles", {
        profiles: next,
        previous: this.data.revision,
      });
    } else {
      sessionStorage.setItem(previewKey, JSON.stringify(next));
      this.needsRestart =
        (this.data.active ?? this.data.revision + 1) !== (next.active ?? next.revision + 1);
    }
    this.data = next;
    if (this.needsRestart) await this.restart();
  }

  async restart() {
    if (inTauri) {
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } else {
      window.location.hash = "/home";
      window.location.reload();
    }
  }
}

export const profiles = new ProfileLibrary();
