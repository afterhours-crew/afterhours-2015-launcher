// The identity a game may use for display or to seed a new game's setup.
// Read inside a Svelte expression for reactive name and picture changes.
import { profiles } from "$lib/state/profiles.svelte";
import type { Person } from "$lib/state/profiles";

export type LauncherProfile = Readonly<Person>;

export function activeProfile(): LauncherProfile | null {
  const person = profiles.active;
  return person ? { ...person } : null;
}
