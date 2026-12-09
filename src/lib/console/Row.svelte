<script lang="ts">
  import type { Snippet } from "svelte";
  import IconChevronRight from "@tabler/icons-svelte/icons/chevron-right";
  import "./console.css";

  // A settings row: a label, maybe a line under it and a value on the right.
  // Cross (Enter) or a click runs it.
  let {
    label,
    description = null,
    value = null,
    chevron = false,
    disabled = false,
    icon,
    onclick,
  }: {
    label: string;
    description?: string | null;
    value?: string | null;
    chevron?: boolean;
    disabled?: boolean;
    icon?: Snippet;
    onclick?: () => void;
  } = $props();
</script>

<button type="button" class="ps-row" data-nav {disabled} {onclick}>
  {#if icon}<span class="icon">{@render icon()}</span>{/if}
  <span class="ps-label">
    <span>{label}</span>
    {#if description}<span class="ps-desc">{description}</span>{/if}
  </span>
  {#if value}<span class="ps-value">{value}</span>{/if}
  {#if chevron}<IconChevronRight size={18} stroke={1.8} aria-hidden="true" class="chev" />{/if}
</button>

<style>
  .icon {
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    width: 24px;
  }
  button :global(.chev) {
    flex: 0 0 auto;
    color: var(--ps-soft);
  }
</style>
