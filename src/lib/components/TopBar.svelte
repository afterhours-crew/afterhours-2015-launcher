<script lang="ts">
  import type { Snippet } from "svelte";
  import IconDownload from "@tabler/icons-svelte/icons/download";
  import IconSettings from "@tabler/icons-svelte/icons/settings";
  import type { View } from "$lib/state/routes";
  import Mark from "./Mark.svelte";
  import WindowControls from "./WindowControls.svelte";

  // The launcher's own bar, above any one game: the wordmark (home) on the
  // left; the update notice, Settings and the time on the right. The driver
  // and their profile belong to a game, so they live in its hub (Header).
  let {
    view,
    onNavigate,
    updateReady = false,
    play,
  }: {
    view: View;
    onNavigate: (view: View) => void;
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
  let time = $derived(now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
</script>

<header data-tauri-drag-region>
  <button type="button" class="brand" onclick={() => onNavigate("home")} aria-label="Games">
    <Mark />
    <span class="wordmark">Afterhours</span>
  </button>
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
