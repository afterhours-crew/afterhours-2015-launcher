<script lang="ts">
  import { navScope } from "./focus";
  import { portal } from "./portal";
  import "./console.css";

  // The Options menu, as the console's: a panel that slides in from the
  // right edge with a list of actions for the screen. Circle closes it.
  // Lifted to the window (portal), so it and its dimming cover all of it.
  let {
    items,
    onClose,
  }: {
    items: { label: string; value?: string; action: () => void }[];
    onClose: () => void;
  } = $props();
</script>

<div class="ps-layer" use:portal>
  <div class="ps-scrim light" role="presentation" onclick={onClose}></div>
  <div class="panel ps-enter" role="menu" aria-label="Options" use:navScope={{ onBack: onClose }}>
    {#each items as item (item.label)}
      <button
        type="button"
        class="item ps-hl"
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
    background: linear-gradient(90deg, rgba(40, 41, 47, 0.97), rgba(26, 27, 31, 0.97));
    display: flex;
    flex-direction: column;
    gap: 2px;
    animation: ps-slide 260ms var(--ps-ease);
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    height: 52px;
    padding: 0 16px;
    border-radius: var(--ps-radius);
    color: var(--ps-text);
    font-size: 18px;
    text-align: left;
  }

  .value {
    font-size: 14px;
    color: var(--ps-soft);
  }
</style>
