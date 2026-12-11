// Why a session did not start, for a person: the bundled Afterhours program
// ends a refused or failed session with one line saying why (its `final`
// event, src-tauri/src/cli.rs). Known lines become a title and what to do;
// anything else is shown as it came. The full line stays in the log.

export interface Refusal {
  title: string;
  /** What happened and what to do, in plain words. */
  text: string;
  /** The program's own words, for the log and for reporting a problem. */
  detail: string;
  /** Whether doing the same again can work once the person has acted. */
  retry: boolean;
}

/** The EA apps and the game, as the program names their processes. */
const PROCESS_NAMES: Record<string, string> = {
  EADesktop: "The EA app",
  Origin: "Origin",
  NFS16: "Need for Speed",
  NFS16_trial: "The Need for Speed trial",
};

export function explainRefusal(message: string): Refusal {
  const detail = message.trim();
  const of = (title: string, text: string, retry: boolean): Refusal => ({
    title,
    text,
    detail,
    retry,
  });

  const process = /Close the existing (\S+) process/.exec(detail);
  if (process) {
    const name = PROCESS_NAMES[process[1]!] ?? process[1]!;
    if (process[1] === "EADesktop" || process[1] === "Origin") {
      return of(
        `Close ${process[1] === "Origin" ? "Origin" : "the EA app"} first`,
        `${name} is running, and the game would connect to it instead of your server. Quit it (right-click its icon by the clock and choose Exit), then try again.`,
        true,
      );
    }
    return of(
      "The game is already running",
      `${name} is already open. Close it, then try again: Afterhours starts the game itself.`,
      true,
    );
  }
  if (/port 3216 is occupied/.test(detail)) {
    return of(
      "Another program is in the way",
      "Port 3216, which the game uses to reach its launcher, is taken: usually by the EA app running in the background. Quit the EA app (right-click its icon by the clock and choose Exit), then try again.",
      true,
    );
  }
  if (/^Unsupported installed file/.test(detail)) {
    return of(
      "This game version isn't supported",
      "The game files are not the version Afterhours supports. Check the game folder in Game files.",
      false,
    );
  }
  if (/^Installed file missing/.test(detail)) {
    return of(
      "Game files are missing",
      "The game folder is missing a file Afterhours needs. Check the game folder in Game files.",
      false,
    );
  }
  if (/launcher registration is missing or unsupported/.test(detail)) {
    return of(
      "The EA app isn't set up",
      "The game is registered with the EA app, and that registration was not found. Install the EA app and sign in once, then try again; Afterhours does not change it.",
      true,
    );
  }
  if (detail === "elevated" || /non-administrator/.test(detail)) {
    return of(
      "Run the launcher normally",
      "The launcher was started as administrator. Close it and open it normally.",
      false,
    );
  }
  if (/Another Afterhours session holds this data directory/.test(detail)) {
    return of(
      "A session is already running",
      "Another Afterhours session is using your saves. Stop it first, then try again.",
      true,
    );
  }
  if (/A mod pack|mod pack "/i.test(detail)) {
    return of("The mod pack can't be played", detail, false);
  }
  return of("The session didn't start", detail, true);
}
