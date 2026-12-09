<script lang="ts">
  import type { View } from "$lib/state/routes";
  import KeyCap from "./KeyCap.svelte";
  import PadButton from "$lib/console/PadButton.svelte";
  import { input } from "$lib/console/input.svelte";

  // The launcher's own sections under the top row: Games, Add a game,
  // Settings. Q and E step through them from anywhere but a text field, the
  // way shoulder buttons do on a console.
  let { view, onNavigate }: { view: View; onNavigate: (view: View) => void } = $props();

  const TABS: { id: View; label: string }[] = [
    { id: "home", label: "Games" },
    { id: "add", label: "Add a game" },
    { id: "settings", label: "Settings" },
  ];

  let index = $derived(TABS.findIndex((t) => t.id === view));

  function typing(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
  }

  function keydown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
    const key = event.key.toLowerCase();
    if (key !== "q" && key !== "e") return;
    const from = index < 0 ? 0 : index;
    const next = key === "q" ? Math.max(0, from - 1) : Math.min(TABS.length - 1, from + 1);
    if (next !== index) onNavigate(TABS[next]!.id);
  }
</script>

<svelte:window onkeydown={keydown} />

<nav aria-label="Launcher">
  <span class="mark first"
    >{#if input.mode === "pad"}<PadButton button="previous" family={input.family} />{:else}<KeyCap
        label="Q"
      />{/if}</span
  >
  {#each TABS as tab (tab.id)}
    <button
      type="button"
      class="tab"
      aria-current={view === tab.id ? "page" : undefined}
      onclick={() => onNavigate(tab.id)}>{tab.label}</button
    >
  {/each}
  <span class="mark last"
    >{#if input.mode === "pad"}<PadButton button="next" family={input.family} />{:else}<KeyCap
        label="E"
      />{/if}</span
  >
</nav>

<style>
  /* The concept's tab row: plain labels, the current one on a soft pill,
     shoulder-key marks at both ends. */
  /* Measured from the concept at 1280 × 720: row centred at y 142, key
     marks 16 px from the tabs, 113 × 36 pill for "My games". */
  nav {
    display: flex;
    align-items: center;
    /* --centre: half of a taller window's extra height (App.svelte). */
    padding: calc(64px + var(--centre, 0px)) 67px 0;
  }
  /* The shoulder marks keep clear of the pill of a tab at either end. */
  .mark {
    display: inline-flex;
  }
  .mark.first {
    margin-right: 16px;
  }
  .mark.last {
    margin-left: 18px;
  }
  .tab {
    height: 36px;
    padding: 0 28px;
    border-radius: var(--radius-pill);
    color: var(--ink);
    font-size: 13px;
    font-weight: 400;
    transition: background 160ms ease-out;
  }
  .tab:hover {
    background: var(--hover);
  }
  .tab[aria-current="page"] {
    background: rgba(255, 255, 255, 0.16);
  }
</style>
