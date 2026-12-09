<script lang="ts">
  import type { Snippet } from "svelte";
  import IconDownload from "@tabler/icons-svelte/icons/download";
  import IconSettings from "@tabler/icons-svelte/icons/settings";
  import { initials } from "$lib/state/launchbar";
  import type { View } from "$lib/state/routes";
  import Mark from "./Mark.svelte";
  import WindowControls from "./WindowControls.svelte";

  // The launcher's own bar, above any one game: Games and Library on the
  // left; the update notice, Settings, the driver and the time on the right.
  // A game's hub uses Header instead, with that game's tabs.
  let {
    view,
    onNavigate,
    driverName,
    avatar = null,
    online = false,
    updateReady = false,
    play,
  }: {
    view: View;
    onNavigate: (view: View) => void;
    driverName: string;
    avatar?: string | null;
    online?: boolean;
    /** A launcher update is downloaded and waits on Settings → Updates. */
    updateReady?: boolean;
    /** The compact Play, on Library and Settings. */
    play?: Snippet;
  } = $props();

  const COLORS = ["style", "speed", "build", "crew", "outlaw", "peach"];
  let fill = $derived(COLORS.includes(avatar ?? "") ? `var(--${avatar})` : "var(--style)");

  let now = $state(new Date());
  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 10_000);
    return () => clearInterval(timer);
  });
  let time = $derived(now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

  const TABS: { id: View; label: string }[] = [
    { id: "home", label: "Games" },
    { id: "library", label: "Library" },
  ];
</script>

<header data-tauri-drag-region>
  <button type="button" class="brand" onclick={() => onNavigate("home")} aria-label="Games">
    <Mark />
    <span class="wordmark">Afterhours</span>
  </button>
  <nav aria-label="Main">
    {#each TABS as tab (tab.id)}
      <button
        type="button"
        class="tab t-nav"
        aria-current={view === tab.id ? "page" : undefined}
        onclick={() => onNavigate(tab.id)}>{tab.label}</button
      >
    {/each}
  </nav>
  <div class="right">
    {#if play}{@render play()}{/if}
    {#if updateReady}
      <button type="button" class="update" onclick={() => onNavigate("settings")}>
        <IconDownload size={16} stroke={1.8} aria-hidden="true" />Update ready
      </button>
    {/if}
    <button
      type="button"
      class="icon"
      aria-label="Settings"
      aria-current={view === "settings" ? "page" : undefined}
      onclick={() => onNavigate("settings")}
    >
      <IconSettings size={20} stroke={1.6} aria-hidden="true" />
    </button>
    <span class="who">
      <span class="avatar" class:online style="background: {fill}" aria-hidden="true"
        >{initials(driverName)}</span
      >
      <span class="name">{driverName}</span>
    </span>
    <span class="time">{time}</span>
    <span class="divider" aria-hidden="true"></span>
    <WindowControls />
  </div>
</header>

<style>
  header {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 20px;
    padding: var(--header-top) var(--space-6) 0;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .wordmark {
    font-weight: 700;
    font-size: 20px;
    letter-spacing: 0.02em;
  }
  nav {
    display: flex;
    gap: 4px;
    margin-left: 12px;
  }
  .tab {
    min-height: 44px;
    padding: 0 12px;
    color: var(--ink-soft);
    border-bottom: 2px solid transparent;
  }
  .tab:hover {
    color: var(--ink);
  }
  .tab[aria-current="page"] {
    color: var(--ink);
    font-weight: 700;
    border-bottom-color: var(--ink);
  }
  .right {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .update {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 14px;
    border-radius: var(--radius-pill);
    background: var(--upcoming-soft);
    border: 1px solid var(--upcoming-edge);
    color: var(--upcoming-ink);
    font-size: 13px;
    font-weight: 600;
  }
  .icon {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ink);
  }
  .icon:hover,
  .icon[aria-current="page"] {
    background: var(--hover);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .avatar {
    width: var(--avatar-md);
    height: var(--avatar-md);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--on-ink);
    font-weight: 700;
    font-size: 13px;
  }
  .avatar.online {
    box-shadow:
      0 0 0 2px rgba(18, 16, 21, 0.8),
      0 0 0 4px var(--crew);
  }
  .name {
    font-weight: 600;
    font-size: 14px;
  }
  .time {
    font-size: 20px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    padding-left: 6px;
  }
  .divider {
    width: 1px;
    height: 24px;
    background: var(--graphite-outline);
  }
</style>
