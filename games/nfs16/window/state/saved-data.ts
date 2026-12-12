import { inTauri, pickFolder } from "$lib/api/tauri";
import type { GameSaveData } from "$lib/games/module";
import { api } from "../api/tauri";
import { hasCapability } from "./capabilities";
import { isLive } from "./launchbar";
import { driverName } from "./profile";
import { records } from "./records.svelte";
import { session } from "./session.svelte";

export function driverSave(): GameSaveData | null {
  const profile = records.profile.kind === "ready" ? records.profile.value : null;
  if (!profile?.active || !profile.save.path || session.settings.server) return null;
  const account = profile.account_id;
  const file = profile.save.path;
  const readOnly = !hasCapability(session.info?.server, "save-data")
    ? "Update the NFS server to save a copy or delete this driver."
    : session.running || isLive(session.status?.state)
      ? "Stop the NFS session on the Server page to save a copy or delete this driver."
      : null;

  const manage = async (action: "open" | "copy" | "delete", destination?: string) => {
    if (!inTauri) throw new Error("Open the desktop launcher to manage save files.");
    return api.manageSave(action, account, file, destination);
  };

  return {
    id: JSON.stringify([file, account]),
    name: driverName(profile) ?? session.settings.player_name ?? "Driver",
    readOnly,
    deleteNote:
      "Other careers and saved copies stay on disk. If another driver is saved in this folder, it becomes active.",
    openFolder: async () => {
      await manage("open");
    },
    saveCopy: async () => {
      if (!inTauri) throw new Error("Open the desktop launcher to save a copy.");
      const destination = await pickFolder("Save a copy of the NFS career");
      return destination ? manage("copy", destination) : null;
    },
    deleteSave: async () => {
      await manage("delete");
      await records.refreshSelectedSave();
    },
  };
}
