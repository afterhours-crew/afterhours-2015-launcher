// Each supported game's cover art, by game id: the portrait key art shown
// on Add a game, on its page and behind the setup wizard.
import nfs16 from "$lib/../assets/covers/nfs16.jpg";

export const COVERS: Readonly<Record<string, string>> = { nfs16 };

/** Each supported game's maker, year and kind, under its name. */
export const FACTS: Readonly<Record<string, string>> = { nfs16: "Ghost Games · 2015 · Racing" };
