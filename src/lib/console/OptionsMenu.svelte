<script lang="ts">
  import { navScope } from "./focus";
  import "./console.css";

  // The Options menu, as the console's: a panel that slides in from the
  // right edge with a list of actions for the screen. Circle closes it.
  let {
    items,
    onClose,
  }: {
    items: { label: string; value?: string; action: () => void }[];
    onClose: () => void;
  } = $props();
</script>

<div class="ps-scrim light" role="presentation" onclick={onClose}></div>
<div class="panel" role="menu" aria-label="Options" use:navScope={{ onBack: onClose }}>
  {#each items as item (item.label)}
    <button
      type="button"
      class="item"
      data-nav
      role="menuitem"
      onclick={() => {
        onClose();
        item.action();
      }}
    >
      <span>{item.label}</span>
      {#if item.value}<span class="value">{item.value}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .light {
    background: rgba(0, 0, 0, 0.25);
  }
  .panel {
    position: fixed;
    z-index: 51;
    top: 0;
    right: 0;
    bottom: 0;
    width: 400px;
    padding: 90px 22px 24px;
    box-sizing: border-box;
    background: rgba(28, 29, 33, 0.96);
    border-left: 1px solid var(--ps-panel-line);
    display: flex;
    flex-direction: column;
    gap: 2px;
    animation: ps-slide 220ms var(--ps-ease);
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    height: 52px;
    padding: 0 16px;
    border-radius: var(--ps-radius);
    border: 1px solid transparent;
    color: var(--ps-text);
    font-size: 18px;
    text-align: left;
  }
  .item:focus {
    border-color: var(--ps-focus-line);
    background: var(--ps-focus-fill);
  }
  .value {
    font-size: 14px;
    color: var(--ps-soft);
  }
</style>
