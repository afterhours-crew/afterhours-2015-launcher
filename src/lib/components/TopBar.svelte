<script lang="ts">
  import IconDownload from "@tabler/icons-svelte/icons/download";
  import type { SettingsPage } from "$lib/state/routes";
  import Mark from "./Mark.svelte";
  import WindowControls from "./WindowControls.svelte";

  // The top row of every screen but a game's setup, in the console design
  // language: the Afterhours mark and name on the left (where a console puts
  // its user; the driver belongs to the game), the time on the right, then
  // the window's own buttons. Settings and About are on the home's row
  // (its Settings tile), so the middle holds only the update icon, and only
  // while an update waits.
  let {
    onNavigate,
    updateReady = false,
    bare = false,
  }: {
    onNavigate: (view: "home" | "settings", page?: SettingsPage | null) => void;
    /** A launcher update is downloaded and waits on Settings → Updates. */
    updateReady?: boolean;
    /** A game's pages: no Afterhours mark and no clock, only the icons. */
    bare?: boolean;
  } = $props();

  let now = $state(new Date());
  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 10_000);
    return () => clearInterval(timer);
  });
  let time = $derived(now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
</script>

<header data-tauri-drag-region>
  {#if !bare}
    <button type="button" class="brand" onclick={() => onNavigate("home")} aria-label="Games">
      <span class="badge"><Mark height={11} /></span>
      <span class="name">Afterhours</span>
    </button>
  {:else}
    <span class="brand" aria-hidden="true"></span>
  {/if}

  <div class="icons">
    {#if updateReady}
      <button
        type="button"
        class="icon"
        aria-label="Update ready"
        onclick={() => onNavigate("settings", "updates")}
      >
        <IconDownload size={19} stroke={2.4} aria-hidden="true" />
        <span class="tip" aria-hidden="true">Update Ready</span>
        <span class="ping" aria-hidden="true"></span>
      </button>
    {/if}
  </div>

  <div class="right">
    {#if !bare}<span class="time">{time}</span>{/if}
  </div>
  <!-- The window's own buttons sit in the corner, off the design's row. -->
  <div class="window"><WindowControls /></div>
</header>

<style>
  header {
    position: relative;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: 26px 70px 0 67px;
    min-height: 44px;
  }
  .brand {
    justify-self: start;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .badge {
    width: 31px;
    height: 31px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--ink);
  }
  .badge :global(path:first-child) {
    fill: var(--on-ink);
  }
  .name {
    font-size: 13px;
    font-weight: 500;
  }
  .icons {
    display: flex;
    gap: 15px;
  }
  .icon {
    position: relative;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--ink);
  }
  .icon:hover {
    background: var(--hover);
  }
  /* The console names a top-row icon in a small label under it while it
     is pointed at, in place of a tooltip. */
  .tip {
    position: absolute;
    top: calc(100% + 8px);
    left: 50%;
    padding: 4px 9px;
    border-radius: 5px;
    background: rgba(28, 30, 35, 0.95);
    color: var(--ps-text, #f2f2f3);
    font-size: 12px;
    white-space: nowrap;
    opacity: 0;
    transform: translate(-50%, -4px);
    pointer-events: none;
    transition:
      opacity 120ms ease-out,
      transform 160ms ease-out;
  }
  .icon:hover .tip,
  .icon:focus-visible .tip {
    opacity: 1;
    transform: translate(-50%, 0);
    transition-delay: 250ms;
  }
  .ping {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--play);
  }
  .window {
    position: absolute;
    top: 2px;
    right: 4px;
    transform: scale(0.8);
    transform-origin: top right;
    opacity: 0.75;
  }
  .window:hover,
  .window:focus-within {
    opacity: 1;
  }
  .right {
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 18px;
  }
  .time {
    font-size: 16px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
</style>
