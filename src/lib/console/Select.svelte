<script lang="ts" generics="T extends string">
  import IconChevronRight from "@tabler/icons-svelte/icons/chevron-right";
  import Tick from "./Tick.svelte";
  import { navScope } from "./focus";
  import { portal } from "./portal";
  import "./console.css";

  // A dropdown, as the console's "Trigger Effect Intensity": the row shows
  // the current value and the same arrow as a row that opens something
  // (Row's chevron), so it reads as a choice; Cross opens a list beside it, the current value
  // ticked and lined up with the row; Cross picks, Circle closes. The list
  // and its dimming are lifted to the window (portal), so the dimming covers
  // the whole window, not only the page the row sits in.
  let {
    label,
    description = null,
    options,
    value = $bindable(),
    disabled = false,
    onchange,
  }: {
    label: string;
    description?: string | null;
    /** `disabled`: shown in the list, not pickable (a step that is coming). */
    options: { value: T; label: string; disabled?: boolean }[];
    value: T;
    disabled?: boolean;
    /** Called with the picked value, after `value` is set. */
    onchange?: (value: T) => void;
  } = $props();

  const ITEM = 44;
  const PAD = 8;
  const WIDTH = 280;

  let row: HTMLButtonElement | undefined = $state();
  let open = $state(false);
  let place = $state({ left: 0, top: 0, origin: 0, height: 0 });

  let current = $derived(options.find((o) => o.value === value)?.label ?? "");

  // Placed in the window's own (possibly zoomed) coordinates: the ratio of
  // the row's drawn width to its layout width is the zoom in effect.
  function show() {
    if (!row) return;
    const r = row.getBoundingClientRect();
    const zoom = r.width / row.offsetWidth || 1;
    const index = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    const viewH = window.innerHeight / zoom;
    // A long list is as tall as the window allows and scrolls.
    const height = Math.min(options.length * ITEM + PAD * 2, viewH - 32);
    let top = (r.top + r.height / 2) / zoom - (PAD + index * ITEM + ITEM / 2);
    top = Math.min(Math.max(16, top), viewH - height - 16);
    // The list grows out of the current value's line.
    place = {
      left: r.right / zoom - WIDTH - 8,
      top,
      origin: PAD + index * ITEM + ITEM / 2,
      height,
    };
    open = true;
  }

  function pick(next: T) {
    const changed = next !== value;
    value = next;
    open = false;
    if (changed) onchange?.(next);
  }
</script>

<button
  bind:this={row}
  type="button"
  class="ps-row ps-hl"
  data-nav
  aria-haspopup="listbox"
  aria-expanded={open}
  {disabled}
  onclick={show}
>
  <span class="ps-label">
    <span>{label}</span>
    {#if description}<span class="ps-reveal"><span><span>{description}</span></span></span>{/if}
  </span>
  <span class="ps-value">{current}</span>
  <IconChevronRight size={18} stroke={1.8} aria-hidden="true" class="chev" />
</button>

{#if open}
  <div class="ps-layer" use:portal>
    <div class="ps-scrim" role="presentation" onclick={() => (open = false)}></div>
    <div
      class="ps-panel popup"
      role="listbox"
      aria-label={label}
      style="left: {place.left}px; top: {place.top}px; width: {WIDTH}px; max-height: {place.height}px; transform-origin: 100% {place.origin}px"
      use:navScope={{ onBack: () => (open = false) }}
    >
      {#each options as option (option.value)}
        <button
          type="button"
          class="item ps-hl"
          data-nav
          data-nav-default={option.value === value ? "" : undefined}
          role="option"
          aria-selected={option.value === value}
          disabled={option.disabled}
          onclick={() => pick(option.value)}
        >
          <span class="tick" aria-hidden="true">
            {#if option.value === value}<Tick size={18} />{/if}
          </span>
          {option.label}
        </button>
      {/each}
    </div>
  </div>
{/if}

<style>
  /* As Row's chevron: soft, and nudged right with the highlight. */
  button :global(.chev) {
    flex: 0 0 auto;
    color: var(--ps-soft);
    transition: transform 200ms var(--ps-ease);
  }
  button:focus :global(.chev) {
    transform: translateX(3px);
    color: var(--ps-text);
  }
  .popup {
    position: fixed;
    z-index: 51;
    padding: 8px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    animation: grow 180ms var(--ps-ease);
  }
  .item {
    display: flex;
    align-items: center;
    gap: 12px;
    /* A long choice wraps inside its own row. */
    min-height: 44px;
    padding: 8px 12px;
    box-sizing: border-box;
    border-radius: var(--ps-radius);
    color: var(--ps-text);
    font-size: 17px;
    line-height: 1.3;
    text-align: left;
  }
  @keyframes grow {
    from {
      opacity: 0;
      transform: scaleY(0.6) scaleX(0.96);
    }
  }
  .item {
    flex: 0 0 auto;
  }
  .item:disabled {
    color: var(--ps-dim);
  }
  .tick {
    width: 20px;
    display: grid;
    place-items: center;
  }
</style>
