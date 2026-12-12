import { activeProfile } from "$lib/games/profile";
import { session } from "./session.svelte";

/** The active local driver's portrait. A remote server owns its driver's identity. */
export function driverPicture(useColor = session.settings.use_driver_color): string | undefined {
  return useColor || session.settings.server ? undefined : activeProfile()?.image;
}
