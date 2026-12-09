<script lang="ts">
  import { untrack } from "svelte";
  import IconArrowDown from "@tabler/icons-svelte/icons/arrow-down";
  import type { OutputLine } from "$lib/api/types";
  import { slideUp } from "$lib/motion";
  import { START, arrived, interrupt, jump, scrolled, type Follow } from "$lib/state/follow";
  import { formatCount } from "$lib/state/format";
  import { consoleRow } from "$lib/state/logs";
  import { reducedMotion } from "$lib/state/motion";

  // A live log in a flat block that scrolls inside itself (H6). It
  // follows the newest line until the reader scrolls up; then it holds
  // their place while lines arrive and offers "Jump to latest" with how
  // many are new. Rows read like the log viewer's: time, level, message.
  let {
    lines,
    received = lines.length,
    empty,
    title = "Log",
  }: {
    /** The newest lines; the session keeps a bounded number. */
    lines: OutputLine[];
    /** Every line received so far, trimmed ones included: counts arrivals past the bound. */
    received?: number;
    empty: string;
    title?: string;
  } = $props();

  let element: HTMLDivElement | undefined = $state();
  let follow = $state<Follow>(START);
  let seen = 0;

  // Each line keeps its key while older ones are dropped from the top, so
  // the browser's scroll anchoring holds a paused reader's place.
  let first = $derived(received - lines.length);

  // Before new lines render, read where the reader actually is: a scroll
  // can land between frames, before its scroll event, and must not be
  // undone by following.
  $effect.pre(() => {
    void received;
    untrack(() => {
      if (element) follow = scrolled(follow, element);
    });
  });

  $effect(() => {
    const total = received;
    const added = total - seen;
    seen = total;
    // A new session cleared the console: follow it from the start.
    const next =
      added < 0
        ? START
        : arrived(
            untrack(() => follow),
            added,
          );
    follow = next;
    // Runs after the new lines are in the page, so the bottom is theirs.
    if (next.following && element) element.scrollTop = element.scrollHeight;
  });

  function onscroll() {
    if (element) follow = scrolled(follow, element);
  }

  function onwheel(event: WheelEvent) {
    if (event.deltaY < 0) follow = interrupt(follow);
  }

  function toLatest() {
    follow = jump(follow);
    element?.scrollTo({
      top: element.scrollHeight,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  }
</script>

<section class="log" aria-label={title}>
  <div class="head">
    <span class="title">{title}</span>
    {#if lines.length > 0}
      <span class="state" aria-live="polite"
        >{follow.following ? "Following" : "Paused · you scrolled up"}</span
      >
    {/if}
  </div>
  <div class="lines" role="log" aria-label="{title} lines" bind:this={element} {onscroll} {onwheel}>
    {#if lines.length === 0}
      <p class="empty">{empty}</p>
    {/if}
    {#each lines as line, i (first + i)}
      {@const row = consoleRow(line)}
      <div class="row">
        <span class="soft">{row.time}</span>
        <span
          class:soft={!row.tone || row.tone === "info"}
          class:warn={row.tone === "warn"}
          class:error={row.tone === "error"}
          >{#if row.tone}<span class="dot" aria-hidden="true"></span>{/if}{row.level}</span
        >
        <span class="message"
          >{row.message}{#if row.detail}<span class="soft detail">{row.detail}</span>{/if}</span
        >
      </div>
    {/each}
  </div>
  {#if !follow.following}
    <button type="button" class="latest" transition:slideUp onclick={toLatest}>
      <IconArrowDown size={14} stroke={2} aria-hidden="true" />
      Jump to Latest{#if follow.unseen > 0}<span>· {formatCount(follow.unseen)} new</span>{/if}
    </button>
  {/if}
</section>

<style>
  /* A live log as a flat block, as the kit's other non-control content:
     a quiet head line, then the lines in the monospace face. */
  .log {
    position: relative;
    flex: 1 1 auto;
    min-height: 160px;
    display: flex;
    flex-direction: column;
    border-radius: var(--ps-radius, 6px);
    background: rgba(255, 255, 255, 0.04);
    overflow: hidden;
  }
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 14px;
    border-bottom: 1px solid var(--ps-line, rgba(255, 255, 255, 0.12));
    font-size: 12px;
  }
  .title {
    color: var(--ps-text, #f2f2f3);
  }
  .state {
    color: var(--ps-soft, #a7a8ae);
  }
  .lines {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    overflow-anchor: auto;
    padding: 6px 0 52px;
    font-family: var(--font-mono);
    font-size: 12px;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
    color: var(--ps-text, #f2f2f3);
    user-select: text;
    -webkit-user-select: text;
  }
  .row {
    display: grid;
    grid-template-columns: 64px 74px minmax(0, 1fr);
    gap: 12px;
    align-items: baseline;
    padding: 3px 14px;
  }
  .message {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .detail {
    margin-left: 8px;
  }
  .soft {
    color: var(--ps-soft, #a7a8ae);
  }
  .warn {
    color: #ffd772;
  }
  .error {
    color: #ff8a7a;
  }
  .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 7px;
    border-radius: 50%;
    background: currentColor;
  }
  .empty {
    margin: 0;
    padding: 10px 14px;
    font-family: var(--font-ui);
    font-size: 13px;
    color: var(--ps-soft, #a7a8ae);
  }
  /* "Jump to Latest": the console's white button, small. */
  .latest {
    position: absolute;
    left: 50%;
    bottom: 12px;
    translate: -50% 0;
    height: 30px;
    padding: 0 14px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    border-radius: 8px;
    background: #f2f2f3;
    color: #121318;
    font-weight: 500;
    font-size: 12px;
    white-space: nowrap;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  }
</style>
