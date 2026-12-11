// Personal information in what a player might share (H7). Pure: which
// sources hold personal information and
// "Hide my user name", which replaces the Windows user name in paths with
// %USERNAME% in everything the launcher copies.

export const REDACTED = "%USERNAME%";

/** A source that always holds personal information, and what it holds. */
export interface PersonalSource {
  id: "ea-desktop-logs" | "crash-dumps" | "protocol-recording";
  title: string;
  /** One line: what of the player's it holds. */
  holds: string;
}

export const PERSONAL_SOURCES: readonly PersonalSource[] = [
  {
    id: "ea-desktop-logs",
    title: "EA Desktop logs",
    holds: "Your EA account name, email and IDs",
  },
  {
    id: "crash-dumps",
    title: "Game crash dumps",
    holds: "Anything that was in the game's memory",
  },
  {
    id: "protocol-recording",
    title: "Protocol recording",
    holds: "Your account identity, every message",
  },
];

export function personalSource(id: string): PersonalSource | null {
  return PERSONAL_SOURCES.find((s) => s.id === id) ?? null;
}

/** What a save's account table holds when it identifies the player; `null` otherwise. */
export function personalTable(entryId: string): string | null {
  return entryId === "domain:identity" ? "Your driver name, persona and account IDs" : null;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replace the user name with %USERNAME%: the folder after `Users` (or
 * `home`) in any path, whatever it is called there (including a short
 * 8.3 name such as SNOWWH~1), and the user name itself wherever it stands
 * as a whole word, in any case. A name inside a longer word is left alone.
 */
export function redactUserName(text: string, userName: string | null): string {
  let out = text.replace(
    /([A-Za-z]:[\\/]+Users[\\/]+|\/(?:Users|home)\/)([^\\/:*?"<>|\r\n]+)/gi,
    (_, head: string) => `${head}${REDACTED}`,
  );
  const name = userName?.trim();
  if (name) {
    const word = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(name)}(?![\\p{L}\\p{N}_])`, "giu");
    out = out.replace(word, REDACTED);
  }
  return out;
}

/** A path for Copy path, with the user name hidden when asked. */
export function copyablePath(path: string, hide: { on: boolean; userName: string | null }): string {
  return hide.on ? redactUserName(path, hide.userName) : path;
}
