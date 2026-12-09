<script lang="ts">
  import type { Snippet } from "svelte";
  import IconDownload from "@tabler/icons-svelte/icons/download";
  import IconInfoCircleFilled from "@tabler/icons-svelte/icons/info-circle-filled";
  import IconSettingsFilled from "@tabler/icons-svelte/icons/settings-filled";
  import type { Section, View } from "$lib/state/routes";
  import Mark from "./Mark.svelte";
  import WindowControls from "./WindowControls.svelte";

  // The top row of every screen but a game's setup, in the console design
  // language: the Afterhours mark and name on the left (where a console puts
  // its user; the driver belongs to the game), three round icons in the
  // middle (about, updates, settings), the time on the right, then the
  // window's own buttons.
  let {
    view,
    onNavigate,
    updateReady = false,
    play,
  }: {
    view: View;
    onNavigate: (view: View, section?: Section | null) => void;
    /** A launcher update is downloaded and waits on Settings → Updates. */
    updateReady?: boolean;
    /** The compact Play, on Settings once a game is added. */
    play?: Snippet;
  } = $props();

  let now = $state(new Date());
  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 10_000);
    return () => clearInterval(timer);
  });
  let time = $derived(now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
</script>

<header data-tauri-drag-region>
  <button type="button" class="brand" onclick={() => onNavigate("home")} aria-label="Games">
    <span class="badge"><Mark height={12} /></span>
    <span class="name">Afterhours</span>
  </button>

  <div class="icons">
    <button
      type="button"
      class="icon"
      aria-label="About this build"
      title="About"
      onclick={() => onNavigate("settings", "about")}
      ><IconInfoCircleFilled size={26} aria-hidden="true" /></button
    >
    <button
      type="button"
      class="icon"
      aria-label={updateReady ? "Update ready" : "Updates"}
      title={updateReady ? "Update ready" : "Updates"}
      onclick={() => onNavigate("settings", "updates")}
    >
      <IconDownload size={24} stroke={2.2} aria-hidden="true" />
      {#if updateReady}<span class="ping" aria-hidden="true"></span>{/if}
    </button>
    <button
      type="button"
      class="icon"
      aria-label="Settings"
      aria-current={view === "settings" ? "page" : undefined}
      title="Settings"
      onclick={() => onNavigate("settings")}
      ><IconSettingsFilled size={24} aria-hidden="true" /></button
    >
  </div>

  <div class="right">
    {#if play}{@render play()}{/if}
    <span class="time">{time}</span>
    <WindowControls />
  </div>
</header>

<style>
  header {
    position: relative;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: 26px 68px 0;
    min-height: 44px;
  }
  .brand {
    justify-self: start;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .badge {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--ink);
  }
  .badge :global(path:first-child) {
    fill: var(--on-ink);
  }
  .name {
    font-size: 14px;
    font-weight: 500;
  }
  .icons {
    display: flex;
    gap: 18px;
  }
  .icon {
    position: relative;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--ink);
  }
  .icon:hover,
  .icon[aria-current="page"] {
    background: var(--hover);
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
  .right {
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 18px;
  }
  .time {
    font-size: 19px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
</style>
