<script lang="ts" generics="T extends string">
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import { navScope } from "./focus";
  import "./console.css";

  // A dropdown, as the console's "Trigger Effect Intensity": the row shows
  // the current value; Cross opens a list beside it, the current value
  // ticked and lined up with the row; Cross picks, Circle closes.
  let {
    label,
    description = null,
    options,
    value = $bindable(),
  }: {
    label: string;
    description?: string | null;
    options: { value: T; label: string }[];
    value: T;
  } = $props();

  const ITEM = 44;
  const PAD = 8;
  const WIDTH = 280;

  let row: HTMLButtonElement | undefined = $state();
  let open = $state(false);
  let place = $state({ left: 0, top: 0 });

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
    const height = options.length * ITEM + PAD * 2;
    const viewH = window.innerHeight / zoom;
    let top = (r.top + r.height / 2) / zoom - (PAD + index * ITEM + ITEM / 2);
    top = Math.min(Math.max(16, top), viewH - height - 16);
    place = { left: r.right / zoom - WIDTH - 8, top };
    open = true;
  }

  function pick(next: T) {
    value = next;
    open = false;
  }
</script>

<button
  bind:this={row}
  type="button"
  class="ps-row"
  data-nav
  aria-haspopup="listbox"
  aria-expanded={open}
  onclick={show}
>
  <span class="ps-label">
    <span>{label}</span>
    {#if description}<span class="ps-desc">{description}</span>{/if}
  </span>
  <span class="ps-value">{current}</span>
</button>

{#if open}
  <div class="ps-scrim" role="presentation" onclick={() => (open = false)}></div>
  <div
    class="ps-panel popup"
    role="listbox"
    aria-label={label}
    style="left: {place.left}px; top: {place.top}px; width: {WIDTH}px"
    use:navScope={{ onBack: () => (open = false) }}
  >
    {#each options as option (option.value)}
      <button
        type="button"
        class="item"
        data-nav
        data-nav-default={option.value === value ? "" : undefined}
        role="option"
        aria-selected={option.value === value}
        onclick={() => pick(option.value)}
      >
        <span class="tick" aria-hidden="true">
          {#if option.value === value}<IconCheck size={18} stroke={2} />{/if}
        </span>
        {option.label}
      </button>
    {/each}
  </div>
{/if}

<style>
  .popup {
    position: fixed;
    z-index: 51;
    padding: 8px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    animation: ps-fade 120ms var(--ps-ease);
  }
  .item {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 44px;
    padding: 0 12px;
    border-radius: var(--ps-radius);
    border: 1px solid transparent;
    color: var(--ps-text);
    font-size: 17px;
    text-align: left;
  }
  .item:focus {
    border-color: var(--ps-focus-line);
    background: var(--ps-focus-fill);
  }
  .tick {
    width: 20px;
    display: grid;
    place-items: center;
  }
</style>
