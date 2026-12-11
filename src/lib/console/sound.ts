// The console's UI sounds, synthesised: the PS5 menus give short, sharp
// cues as you move (press coverage of the console's sound design; no
// recordings are used). A tick on each move, a rising pair on select, a
// falling pair on back, a soft rise when an overlay opens, clicks for
// switches and keys. Quiet, and off with `setSound(false)`; the choice is
// kept in this browser.

export type Cue = "move" | "select" | "back" | "open" | "on" | "off" | "key" | "edge";

const KEY = "console-kit-sound";
let ctx: AudioContext | null = null;
let enabled = typeof localStorage === "undefined" ? true : localStorage.getItem(KEY) !== "off";

export function soundOn(): boolean {
  return enabled;
}

export function setSound(on: boolean): void {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // Not kept; it still applies now.
  }
}

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** One short tone gliding from `from` to `to` Hz. */
function tone(
  a: AudioContext,
  from: number,
  to: number,
  length: number,
  volume: number,
  delay = 0,
  type: OscillatorType = "sine",
) {
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

export function play(cue: Cue): void {
  if (!enabled) return;
  const a = audio();
  if (!a) return;
  switch (cue) {
    case "move":
      tone(a, 2300, 1900, 0.03, 0.03, 0, "triangle");
      break;
    case "select":
      tone(a, 1320, 1320, 0.05, 0.04);
      tone(a, 1980, 1980, 0.07, 0.035, 0.045);
      break;
    case "back":
      tone(a, 1480, 1480, 0.05, 0.035);
      tone(a, 990, 990, 0.08, 0.03, 0.045);
      break;
    case "open":
      tone(a, 700, 1400, 0.12, 0.025);
      break;
    case "on":
      tone(a, 1700, 2100, 0.04, 0.035, 0, "triangle");
      break;
    case "off":
      tone(a, 1500, 1100, 0.04, 0.03, 0, "triangle");
      break;
    case "key":
      tone(a, 2600, 2400, 0.02, 0.025, 0, "triangle");
      break;
    case "edge":
      tone(a, 240, 200, 0.05, 0.03);
      break;
  }
}
