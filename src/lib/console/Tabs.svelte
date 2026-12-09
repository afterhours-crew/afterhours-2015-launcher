<script lang="ts" generics="T extends string">
  import "./console.css";

  // A row of tabs inside a page (a section's own sub-pages), as the
  // console's tab rows: plain labels, the open one with an underline that
  // slides to it. Cross (Enter) or a click opens a tab; the highlight moves
  // along the row with left and right.
  let {
    items,
    value = $bindable(),
    label,
    onselect,
  }: {
    items: { id: T; label: string; disabled?: boolean }[];
    value: T;
    label: string;
    onselect?: (id: T) => void;
  } = $props();

  let strip: HTMLDivElement | undefined = $state();
  let bar = $state({ left: 0, width: 0 });

  // The underline follows the open tab; it is placed again when the tabs
  // themselves change (a tab enabled late) or the strip changes size.
  function place() {
    const el = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el) bar = { left: el.offsetLeft + 14, width: el.offsetWidth - 28 };
  }
  $effect(() => {
    void value;
    void items;
    place();
  });
  $effect(() => {
    if (!strip) return;
    const watch = new ResizeObserver(place);
    watch.observe(strip);
    return () => watch.disconnect();
  });

  function open(id: T) {
    if (id === value) return;
    value = id;
    onselect?.(id);
  }
</script>

<div
  class="tabs"
  role="tablist"
  aria-label={label}
  bind:this={strip}
  data-nav-group
  data-nav-current
>
  {#each items as item (item.id)}
    <button
      type="button"
      role="tab"
      class="tab ps-hl"
      data-nav
      aria-selected={item.id === value}
      aria-current={item.id === value ? "page" : undefined}
      disabled={item.disabled}
      onclick={() => open(item.id)}>{item.label}</button
    >
  {/each}
  <span class="bar" style="transform: translateX({bar.left}px); width: {bar.width}px"></span>
</div>

<style>
  .tabs {
    position: relative;
    display: flex;
    gap: 4px;
    margin: 0 0 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--ps-line);
  }
  .tab {
    height: 42px;
    padding: 0 14px;
    border-radius: var(--ps-radius);
    color: var(--ps-dim);
    font-size: var(--ps-tab-font);
    white-space: nowrap;
  }
  .tab[aria-selected="true"] {
    color: var(--ps-text);
  }
  .tab:focus {
    color: var(--ps-text);
  }
  .tab:disabled {
    opacity: 0.5;
  }
  .bar {
    position: absolute;
    left: 0;
    bottom: -1px;
    height: 2px;
    border-radius: 1px;
    background: var(--ring);
    transition:
      transform 220ms var(--ps-ease),
      width 220ms var(--ps-ease);
  }
  @media (prefers-reduced-motion: reduce) {
    .bar {
      transition: none;
    }
  }
</style>
