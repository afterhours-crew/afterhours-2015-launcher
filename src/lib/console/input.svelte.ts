import { PAD_KEYS, PadReader, padFamily, type PadAction, type PadFamily } from "./pad";

// What the player is using right now, a controller or the keyboard and
// mouse, and which controller: the hints show that controller's buttons,
// and text fields open the on-screen keyboard only for a controller.
export const input = $state<{ mode: "keys" | "pad"; family: PadFamily }>({
  mode: "keys",
  family: "xbox",
});

let installed = false;

/**
 * Reads a connected controller every frame and turns it into the keys the
 * window already answers (pad.ts: PAD_KEYS), sent to the highlighted item;
 * Cross / A also presses it, as Enter does. Any real key or mouse use
 * switches back to keyboard and mouse.
 */
export function startPad(): void {
  if (installed || typeof window === "undefined" || !navigator.getGamepads) return;
  installed = true;
  const reader = new PadReader();
  let frame = 0;
  const connected = () => [...navigator.getGamepads()].find((p) => p?.connected) ?? null;

  const poll = () => {
    const pad =
      [...navigator.getGamepads()].find((p) => p?.connected && p.mapping === "standard") ?? null;
    const active = document.visibilityState === "visible" && document.hasFocus();
    const actions = reader.read(pad, active, performance.now());
    if (pad && actions.length > 0) {
      input.mode = "pad";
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

  const toKeys = () => {
    input.mode = "keys";
  };
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.isTrusted) toKeys();
    },
    true,
  );
  window.addEventListener("pointerdown", toKeys, true);
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.isTrusted && (event.movementX !== 0 || event.movementY !== 0)) toKeys();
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
