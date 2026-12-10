import { compareVersions } from "$lib/state/version";

/** Shown once after an update changed the bundled server, until the next start. */
export function serverChangeNotice(lastTag: string | null, currentTag: string): string | null {
  if (!lastTag || compareVersions(lastTag, currentTag) === 0) return null;
  return `The server is now ${currentTag} (was ${lastTag}). Your next start may rebuild the game content cache, which can take a few minutes.`;
}
