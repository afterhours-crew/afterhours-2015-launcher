// The highlight, as on the console: one item is always highlighted; the
// arrow keys (directional buttons) move it to the nearest item that way;
// Enter or Space (Cross) selects it; Escape or Backspace (Circle) goes back.
// An overlay opens a scope that keeps the highlight inside it until it
// closes, then the highlight returns to the item that opened it.
//
// Items are elements with `data-nav`. A scope is an element using the
// `navScope` action; it owns the items inside it that are not inside a
// nested scope. A group (`data-nav-group`, such as a category column)
// remembers its place: moving into it lands on its current item
// (`aria-current` or `aria-checked`), else the one last highlighted there,
// as the console returns to the open category.

import { ARROWS, nearest } from "./nav";
import { play } from "./sound";

interface Scope {
  root: HTMLElement;
  onBack?: (() => void) | undefined;
  restore: HTMLElement | null;
}

const scopes: Scope[] = [];
let installed = false;
let last: HTMLElement | null = null;
/** The group the highlight was last in, kept for when its item goes away. */
let lastGroup: Element | null = null;
/** Where the highlighted item sat, to land nearest to it. */
let lastY = 0;
const remembered = new WeakMap<Element, HTMLElement>();

function top(): Scope | undefined {
  return scopes[scopes.length - 1];
}

function visible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** The items the highlight may move between now. */
export function items(): HTMLElement[] {
  const scope = top();
  if (!scope) return [];
  return [...scope.root.querySelectorAll<HTMLElement>("[data-nav]")].filter(
    (el) =>
      el.closest("[data-nav-scope]") === scope.root &&
      !(el as HTMLButtonElement).disabled &&
      el.getAttribute("aria-disabled") !== "true" &&
      visible(el),
  );
}

/** Highlight `el` (moves keyboard focus and keeps it in view). */
export function highlight(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
  // A row that folds open its description grows after arriving: keep all
  // of it in view once it has.
  setTimeout(() => {
    if (document.activeElement === el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, 260);
  last = el;
  const group = el.closest("[data-nav-group]");
  if (group) remembered.set(group, el);
}

/** Where the highlight lands when it moves into `target`'s group from outside. */
function landing(target: HTMLElement, from: HTMLElement, all: HTMLElement[]): HTMLElement {
  const group = target.closest("[data-nav-group]");
  if (!group || group === from.closest("[data-nav-group]")) return target;
  const inGroup = all.filter((el) => group.contains(el));
  const current = inGroup.find(
    (el) =>
      el.getAttribute("aria-current") === "page" || el.getAttribute("aria-checked") === "true",
  );
  const before = remembered.get(group);
  if (group.hasAttribute("data-nav-current") && current) return current;
  if (before && inGroup.includes(before)) return before;
  // A page entered for the first time starts at its top.
  if (group.hasAttribute("data-nav-first")) return inGroup[0] ?? target;
  return target;
}

function first(scope: Scope): HTMLElement | undefined {
  const all = items();
  return (
    all.find((el) => el.hasAttribute("data-nav-default")) ??
    all.find((el) => el.getAttribute("aria-checked") === "true") ??
    all[0]
  );
}

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

function keydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const scope = top();
  if (!scope) return;
  const dir = ARROWS[event.key];
  if (dir) {
    if (typing(event.target)) return;
    event.preventDefault();
    const all = items();
    const active = document.activeElement as HTMLElement | null;
    if (!active || !all.includes(active)) {
      highlight(first(scope));
      return;
    }
    const others = all.filter((el) => el !== active);
    const i = nearest(
      active.getBoundingClientRect(),
      others.map((el) => el.getBoundingClientRect()),
      dir,
    );
    if (i >= 0) {
      highlight(landing(others[i]!, active, all));
      play("move");
    } else {
      // Nothing that way: a dull knock, and the highlight nudges.
      play("edge");
      nudge(active, dir);
    }
    return;
  }
  if (event.key === "Escape" || (event.key === "Backspace" && !typing(event.target))) {
    if (scope.onBack) {
      event.preventDefault();
      play("back");
      scope.onBack();
    }
    return;
  }
  if (typing(event.target)) return;
  const name = { o: "options", t: "triangle" }[event.key.toLowerCase()];
  if (name) window.dispatchEvent(new CustomEvent(`console-${name}`));
}

/** A short shove of the highlighted item toward where nothing is. */
function nudge(el: HTMLElement, dir: string) {
  const d = { up: [0, -4], down: [0, 4], left: [-4, 0], right: [4, 0] }[dir] ?? [0, 0];
  el.animate(
    [
      { transform: "translate(0, 0)" },
      { transform: `translate(${d[0]}px, ${d[1]}px)` },
      { transform: "translate(0, 0)" },
    ],
    { duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
  );
}

/** Selecting an item plays the select sound; nothing presses in. */
function pressed(event: MouseEvent) {
  const el = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-nav]");
  if (!el || !items().includes(el)) return;
  if (!el.hasAttribute("data-nav-quiet")) play("select");
}

function focusin(event: FocusEvent) {
  const el = event.target as HTMLElement | null;
  // A click focuses an item too: it counts as where the highlight is.
  if (!el?.hasAttribute?.("data-nav")) return;
  last = el;
  lastGroup = el.closest("[data-nav-group]");
  const box = el.getBoundingClientRect();
  lastY = box.top + box.height / 2;
}

// The highlight never disappears: a click on empty space puts it back. When
// the highlighted item itself went away (a list that became a details page,
// a button that is done), the highlight stays in the same group, so it never
// jumps to a menu whose items open when highlighted.
function focusout() {
  requestAnimationFrame(() => {
    const scope = top();
    if (!scope) return;
    const active = document.activeElement;
    if (active && active !== document.body && scope.root.contains(active)) return;
    if (last && scope.root.contains(last) && last.isConnected) {
      highlight(last);
      return;
    }
    const group = lastGroup;
    const inGroup =
      group && group.isConnected && scope.root.contains(group)
        ? items().filter((el) => group.contains(el))
        : [];
    const distance = (el: HTMLElement) => {
      const box = el.getBoundingClientRect();
      return Math.abs(box.top + box.height / 2 - lastY);
    };
    const near = inGroup.sort((a, b) => distance(a) - distance(b))[0];
    highlight(near ?? first(scope));
  });
}

// Moving the mouse moves the highlight, as the cursor does in the console's
// browser. Only real movement counts: a page that changes under a resting
// pointer leaves the highlight where the keys put it.
function pointermove(event: PointerEvent) {
  if (event.pointerType !== "mouse" || (event.movementX === 0 && event.movementY === 0)) return;
  const el = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-nav]");
  if (el && items().includes(el) && document.activeElement !== el) {
    el.focus({ preventScroll: true });
    last = el;
  }
}

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("keydown", keydown);
  window.addEventListener("focusout", focusout);
  window.addEventListener("focusin", focusin);
  window.addEventListener("pointermove", pointermove);
  window.addEventListener("click", pressed, true);
}

/**
 * Svelte action: the element becomes the scope the highlight stays in until
 * it goes away. `onBack` runs on Circle (Escape or Backspace).
 */
export function navScope(node: HTMLElement, options: { onBack?: () => void } = {}) {
  install();
  node.setAttribute("data-nav-scope", "");
  if (scopes.length > 0) play("open");
  const scope: Scope = {
    root: node,
    onBack: options.onBack,
    restore: document.activeElement as HTMLElement | null,
  };
  scopes.push(scope);
  requestAnimationFrame(() => {
    if (top() === scope) highlight(first(scope));
  });
  return {
    update(next: { onBack?: () => void } = {}) {
      scope.onBack = next.onBack;
    },
    destroy() {
      const i = scopes.indexOf(scope);
      if (i >= 0) scopes.splice(i, 1);
      const back = scope.restore;
      if (back && back.isConnected) requestAnimationFrame(() => highlight(back));
    },
  };
}
