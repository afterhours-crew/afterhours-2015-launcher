<script lang="ts">
  import IconUser from "@tabler/icons-svelte/icons/user";
  import { play } from "$lib/console/sound";
  import Tick from "$lib/console/Tick.svelte";
  import "$lib/console/console.css";

  // A row for a source that holds personal information. Unlike a kit row,
  // what it holds is always in view under the label, beside an amber
  // "Personal info" tag, never only while highlighted. Three shapes: a
  // check box (the report's Include list, `checked` + `onchange`), an
  // action (`onclick`, such as Copy Path), or a plain line the highlight
  // passes over.
  let {
    label,
    holds,
    note = null,
    value = null,
    checked,
    onchange,
    onclick,
  }: {
    label: string;
    /** What of the player's it holds. */
    holds: string;
    /** A further line, such as which files these are. */
    note?: string | null;
    value?: string | null;
    /** Set for a check box row. */
    checked?: boolean;
    onchange?: (checked: boolean) => void;
    onclick?: () => void;
  } = $props();

  let box = $derived(checked !== undefined);

  function press() {
    if (box) {
      const next = !checked;
      play(next ? "on" : "off");
      onchange?.(next);
    } else onclick?.();
  }
</script>

{#snippet body()}
  {#if box}
    <span class="box" class:on={checked} aria-hidden="true">
      {#if checked}<Tick size={18} />{/if}
    </span>
  {/if}
  <span class="ps-label">
    <span>{label}</span>
    <span class="holds">{holds}</span>
    {#if note}<span class="note">{note}</span>{/if}
  </span>
  <span class="pii" role="img" aria-label="Personal info: {holds}">
    <IconUser size={14} stroke={2} aria-hidden="true" /><span aria-hidden="true">Personal info</span
    >
  </span>
  {#if value}<span class="ps-value">{value}</span>{/if}
{/snippet}

{#if box}
  <button
    type="button"
    class="ps-row ps-hl"
    data-nav
    data-nav-quiet
    role="checkbox"
    aria-checked={checked}
    onclick={press}>{@render body()}</button
  >
{:else if onclick}
  <button type="button" class="ps-row ps-hl" data-nav onclick={press}>{@render body()}</button>
{:else}
  <div class="ps-row still">{@render body()}</div>
{/if}

<style>
  .still {
    position: relative;
  }
  .holds,
  .note {
    font-size: 14px;
    line-height: 1.4;
    color: var(--ps-soft);
    padding-top: 3px;
  }
  .note {
    overflow-wrap: anywhere;
  }
  .pii {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 10px;
    border-radius: 13px;
    background: rgba(255, 194, 51, 0.14);
    border: 1px solid rgba(255, 194, 51, 0.45);
    color: #ffd772;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }
  .pii :global(svg) {
    flex: 0 0 auto;
  }
  .box {
    flex: 0 0 auto;
    width: 22px;
    height: 22px;
    box-sizing: border-box;
    border-radius: 4px;
    border: 1.5px solid rgba(255, 255, 255, 0.6);
    display: grid;
    place-items: center;
    color: #fff;
    transition:
      background 160ms var(--ps-ease),
      border-color 160ms var(--ps-ease);
  }
  .box.on {
    background: var(--ps-blue);
    border-color: var(--ps-blue);
  }
</style>
