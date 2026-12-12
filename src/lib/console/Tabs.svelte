<script lang="ts" generics="T extends string">
  import Tick from "./Tick.svelte";
  import "./console.css";

  // A row of tabs inside a page (a section's own sub-pages), as the
  // console's tab rows: plain labels, the open one with an underline that
  // slides to it. Moving the highlight onto a tab opens it at once (left and
  // right walk the row); a click opens one too. L1 / R1 (LB / RB, or Q / E)
  // switch tabs from anywhere on the page. A tab can carry the kit's tick
  // (as a dropdown ticks its current value) when it is the chosen one of
  // the row in some way other than being open; `tick` is what it stands for,
  // for a screen reader.
  let {
    items,
    value = $bindable(),
    label,
    onselect,
    initialFocus = false,
  }: {
    items: { id: T; label: string; disabled?: boolean; tick?: string | null }[];
    value: T;
    label: string;
    onselect?: (id: T) => void;
    /** Focus the open tab when its page first appears. */
    initialFocus?: boolean;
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

  function shoulder(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const el = event.target as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)))
      return;
    // An overlay (a dialog, the keyboard) keeps its own keys.
    if (document.querySelectorAll("[data-nav-scope]").length > 1) return;
    const key = event.key.toLowerCase();
    if (key !== "q" && key !== "e") return;
    const open_ = items.filter((item) => !item.disabled);
    const from = open_.findIndex((item) => item.id === value);
    const next = open_[key === "q" ? from - 1 : from + 1];
    if (!next) return;
    event.preventDefault();
    const inside = strip?.contains(document.activeElement);
    open(next.id);
    if (inside) {
      requestAnimationFrame(() =>
        strip?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true }),
      );
    }
  }
</script>

<svelte:window onkeydown={shoulder} />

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
      data-nav-default={initialFocus && item.id === value ? "" : undefined}
      aria-selected={item.id === value}
      aria-current={item.id === value ? "page" : undefined}
      disabled={item.disabled}
      onfocus={() => open(item.id)}
      onclick={() => open(item.id)}
      >{#if item.tick}<Tick size={15} />{/if}{item.label}{#if item.tick}<span class="said"
          >, {item.tick}</span
        >{/if}</button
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
    display: inline-flex;
    align-items: center;
    gap: 6px;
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
  /* Read out, not shown. */
  .said {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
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
