// The game whose page is open on Add a game (its id), or null for the
// rows. Kept outside the view so the window's background can show the
// game's art behind its page.
export const addPage = $state<{ game: string | null }>({ game: null });
