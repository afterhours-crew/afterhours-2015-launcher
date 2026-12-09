/**
 * Svelte action: moves an overlay (a dialog, the on-screen keyboard) to the
 * top of the window, out of the page it was opened from, so no scrolling
 * box or moving list it sits in can clip or shift it. It stays inside the
 * window's scaled frame (`.window`), so it scales with everything else.
 */
export function portal(node: HTMLElement) {
  const host = node.closest(".window") ?? document.body;
  if (node.parentElement !== host) host.appendChild(node);
  return {
    destroy() {
      node.remove();
    },
  };
}
