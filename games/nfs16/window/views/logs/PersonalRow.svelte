<script lang="ts">
  import IconUser from "@tabler/icons-svelte/icons/user";
  import "$lib/console/console.css";

  // A row for a source that holds personal information. Unlike a kit row,
  // what it holds is always in view under the label, beside an amber
  // "Personal info" tag, never only while highlighted. It can also open a folder or copy a path.
  let {
    label,
    holds,
    note = null,
    value = null,
    onclick,
  }: {
    label: string;
    /** What of the player's it holds. */
    holds: string;
    /** A further line, such as which files these are. */
    note?: string | null;
    value?: string | null;
    onclick?: () => void;
  } = $props();
</script>

{#snippet body()}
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

{#if onclick}
  <button type="button" class="ps-row ps-hl" data-nav {onclick}>{@render body()}</button>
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
</style>
