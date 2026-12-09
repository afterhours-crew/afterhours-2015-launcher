<script lang="ts">
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import "./console.css";

  // A row with a check box at its left, for settings that are one of many
  // ticks in a list. Cross (Enter) or a click ticks it.
  let {
    label,
    description = null,
    checked = $bindable(false),
  }: { label: string; description?: string | null; checked?: boolean } = $props();
</script>

<button
  type="button"
  class="ps-row"
  data-nav
  role="checkbox"
  aria-checked={checked}
  onclick={() => (checked = !checked)}
>
  <span class="box" class:on={checked} aria-hidden="true">
    {#if checked}<IconCheck size={16} stroke={3} />{/if}
  </span>
  <span class="ps-label">
    <span>{label}</span>
    {#if description}<span class="ps-desc">{description}</span>{/if}
  </span>
</button>

<style>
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
    transition: background 120ms var(--ps-ease);
  }
  .box.on {
    background: var(--ps-blue);
    border-color: var(--ps-blue);
  }
</style>
