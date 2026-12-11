/**
 * Svelte action: a display-only field (an information row, a note, a
 * block of text) that takes the highlight like any row, so the keys and a
 * controller walk a whole page and it scrolls along, but does nothing when
 * chosen. The mouse leaves it plain: no highlight on hover or click
 * (console.css, html[data-pointer]).
 */
export function passive(node: HTMLElement) {
  node.setAttribute("data-nav", "");
  node.setAttribute("data-nav-passive", "");
  node.setAttribute("data-nav-quiet", "");
  if (!node.hasAttribute("tabindex")) node.tabIndex = -1;
  node.classList.add("ps-hl");
}
