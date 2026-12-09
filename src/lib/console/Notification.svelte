<script lang="ts">
  import type { Snippet } from "svelte";
  import IconAlertTriangle from "@tabler/icons-svelte/icons/alert-triangle";
  import IconDownload from "@tabler/icons-svelte/icons/download";
  import IconInfoCircle from "@tabler/icons-svelte/icons/info-circle";
  import IconLoader2 from "@tabler/icons-svelte/icons/loader-2";
  import "./console.css";

  // A notification card, as the console's pop-ups: a dark card at the top
  // right with an icon tile on the left, a title and a line or two, and
  // the card's own buttons under them. One that goes by itself shows its
  // time running out along the bottom edge. Stack several in a
  // `.ps-notifications` column (console.css).
  let {
    title,
    kind = "info",
    timeout = 0,
    onGone,
    actions,
    children,
  }: {
    title: string;
    kind?: "info" | "warn" | "busy" | "update";
    /** Milliseconds before it goes by itself; 0 stays until answered. */
    timeout?: number;
    onGone?: () => void;
    actions?: Snippet;
    children?: Snippet;
  } = $props();

  $effect(() => {
    if (!timeout || !onGone) return;
    const timer = setTimeout(onGone, timeout);
    return () => clearTimeout(timer);
  });
</script>

<section
  class="note ps-panel"
  class:warn={kind === "warn"}
  role={kind === "warn" ? "alert" : "status"}
  aria-label={title}
>
  <span class="tile" aria-hidden="true">
    {#if kind === "warn"}<IconAlertTriangle size={20} stroke={1.8} />
    {:else if kind === "busy"}<IconLoader2 size={20} stroke={1.8} class="spin" />
    {:else if kind === "update"}<IconDownload size={20} stroke={1.8} />
    {:else}<IconInfoCircle size={20} stroke={1.8} />{/if}
  </span>
  <div class="words">
    <h3>{title}</h3>
    {#if children}<div class="text">{@render children()}</div>{/if}
    {#if actions}<div class="actions ps-compact">{@render actions()}</div>{/if}
  </div>
  {#if timeout}<span class="time" style="animation-duration: {timeout}ms" aria-hidden="true"
    ></span>{/if}
</section>

<style>
  .note {
    position: relative;
    width: 380px;
    box-sizing: border-box;
    display: flex;
    gap: 12px;
    padding: 14px 16px;
    border-radius: 8px;
    background: linear-gradient(#1c1f24, #24272b);
    overflow: hidden;
    pointer-events: auto;
    animation: ps-note-in 380ms var(--ps-spring);
  }
  @keyframes ps-note-in {
    from {
      opacity: 0;
      transform: translateX(48px);
    }
  }
  .tile {
    flex: 0 0 auto;
    width: 36px;
    height: 36px;
    border-radius: 6px;
    display: grid;
    place-items: center;
    background: rgba(255, 255, 255, 0.1);
    color: var(--ps-text);
  }
  .warn .tile {
    background: rgba(255, 194, 51, 0.16);
    color: #ffd772;
  }
  .tile :global(.spin) {
    animation: ps-note-spin 1s linear infinite;
  }
  @keyframes ps-note-spin {
    to {
      transform: rotate(360deg);
    }
  }
  .words {
    min-width: 0;
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--ps-text);
  }
  .text {
    font-size: 13px;
    line-height: 1.4;
    color: var(--ps-soft);
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }
  .time {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 100%;
    height: 2px;
    background: rgba(255, 255, 255, 0.5);
    transform-origin: left;
    animation: ps-note-time linear both;
  }
  @keyframes ps-note-time {
    to {
      transform: scaleX(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .note,
    .tile :global(.spin) {
      animation: none;
    }
  }
</style>
