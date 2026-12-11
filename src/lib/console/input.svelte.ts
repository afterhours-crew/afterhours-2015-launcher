import { scroller } from "./focus";
import { PAD_KEYS, PadReader, padFamily, stickScroll, type PadAction, type PadFamily } from "./pad";

// What the player is using right now, a controller or the keyboard and
// mouse, and which controller: the hints show that controller's buttons,
// and text fields open the on-screen keyboard only for a controller.
export const input = $state<{ mode: "keys" | "pad"; family: PadFamily }>({
  mode: "keys",
  family: "xbox",
});

let installed = false;
const navigationKeys = new Set(
  [...Object.values(PAD_KEYS), "Tab", "Backspace", " "].map((key) => key.toLowerCase()),
);

/**
 * Reads a connected controller every frame and turns it into the keys the
 * window already answers (pad.ts: PAD_KEYS), sent to the highlighted item;
 * Cross / A also presses it, as Enter does. Any real key or mouse use
 * switches back to keyboard and mouse.
 */
export function startPad(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const reader = new PadReader();
  let frame = 0;
  let last = performance.now();
  const pads = () => [...(navigator.getGamepads?.() ?? [])];
  const connected = () => pads().some((p) => p?.connected);

  const poll = () => {
    const pad = pads().find((p) => p?.connected && p.mapping === "standard") ?? null;
    const active = document.visibilityState === "visible" && document.hasFocus();
    const now = performance.now();
    const actions = reader.read(pad, active, now);
    // The right stick scrolls the page the highlight is on, or the page's
    // main list when nothing is highlighted, items to pick or not.
    const step = pad && active ? stickScroll(pad.axes[3] ?? 0, Math.min(now - last, 50)) : 0;
    last = now;
    if (step !== 0) {
      input.mode = "pad";
      (scroller(document.activeElement) ?? mainList())?.scrollBy({ top: step });
    }
    if (pad && actions.length > 0) {
      input.mode = "pad";
      document.documentElement.removeAttribute("data-pointer");
      input.family = padFamily(pad.id);
    }
    for (const action of actions) send(action);
    frame = connected() ? requestAnimationFrame(poll) : 0;
  };
  const start = () => {
    if (!frame) frame = requestAnimationFrame(poll);
  };

  window.addEventListener("gamepadconnected", (event) => {
    input.family = padFamily(event.gamepad.id);
    start();
  });
  if (connected()) start();

  // The mouse in use is marked on the page (html[data-pointer]), so
  // display-only fields show no highlight for it (console.css).
  const pointer = (on: boolean) => {
    if (on) document.documentElement.setAttribute("data-pointer", "");
    else document.documentElement.removeAttribute("data-pointer");
  };
  const toKeys = (byPointer: boolean) => {
    input.mode = "keys";
    pointer(byPointer);
  };
  window.addEventListener(
    "keydown",
    (event) => {
      if (!event.isTrusted || event.altKey || event.ctrlKey || event.metaKey) return;
      // System shortcuts such as Print Screen leave the current highlight alone.
      if (navigationKeys.has(event.key.toLowerCase())) toKeys(false);
    },
    true,
  );
  window.addEventListener("pointerdown", () => toKeys(true), true);
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.isTrusted && (event.movementX !== 0 || event.movementY !== 0)) toKeys(true);
    },
    true,
  );
}

function send(action: PadAction): void {
  const focused = document.activeElement;
  const target = focused instanceof HTMLElement ? focused : document.body;
  const event = new KeyboardEvent("keydown", {
    key: PAD_KEYS[action],
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  // A real Enter presses the focused button by itself; a sent one does not.
  if (action === "activate" && !event.defaultPrevented && focused instanceof HTMLElement) {
    if (focused !== document.body) focused.click();
  }
}

/** The largest list on screen that can scroll: the page's main one. */
function mainList(): HTMLElement | null {
  let best: HTMLElement | null = null;
  let area = 0;
  for (const el of document.querySelectorAll<HTMLElement>(".window *")) {
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
    const box = el.getBoundingClientRect();
    if (box.width * box.height > area) {
      area = box.width * box.height;
      best = el;
    }
  }
  return best;
}
