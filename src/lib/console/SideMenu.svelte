<script lang="ts" generics="T extends string">
  import IconClock from "@tabler/icons-svelte/icons/clock";
  import "./console.css";

  // The category column of a settings page, as the console's: categories in
  // dim grey, the open one white; the highlighted one in a filled box.
  // Moving the highlight onto a category opens it, as on the console.
  let {
    items,
    value = $bindable(),
    label,
    onselect,
    look = "settings",
  }: {
    /** `upcoming`: the category exists but is not usable yet (a clock mark). */
    items: { id: T; label: string; upcoming?: boolean }[];
    value: T;
    label: string;
    /** Called when the highlight opens another category. */
    onselect?: (id: T) => void;
    /** `settings`: the console's settings column (dim, filled highlight).
        `ring`: the game page's menu (white, the open one ringed). */
    look?: "settings" | "ring";
  } = $props();

  function open(id: T) {
    if (id === value) return;
    value = id;
    onselect?.(id);
  }
</script>

<nav aria-label={label} class={look} data-nav-group data-nav-current>
  {#each items as item (item.id)}
    <button
      type="button"
      class="ps-hl"
      data-nav
      data-nav-default={item.id === value ? "" : undefined}
      aria-current={item.id === value ? "page" : undefined}
      onfocus={() => open(item.id)}
      onclick={() => open(item.id)}
      >{item.label}{#if item.upcoming}<IconClock
          size={16}
          stroke={1.8}
          aria-label="Coming in a future update"
          class="soon"
        />{/if}</button
    >
  {/each}
</nav>

<style>
  nav {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  button {
    position: relative;
    height: 52px;
    padding: 0 18px;
    border-radius: var(--ps-radius);
    border: 1px solid transparent;
    color: var(--ps-dim);
    font-size: 19px;
    text-align: left;
    transition: color 160ms var(--ps-ease);
  }
  button :global(.soon) {
    margin-left: 8px;
    vertical-align: -2px;
    color: #cdb8ff;
  }
  button[aria-current="page"] {
    color: var(--ps-text);
  }
  /* The highlight: leaving is instant, arriving fades in after a beat. */
  button:focus {
    color: var(--ps-text);
    background: var(--ps-menu-fill);
    border-color: rgba(255, 255, 255, 0.28);
    transition:
      color 120ms var(--ps-ease),
      background 150ms var(--ps-ease) var(--ps-arrive-delay),
      border-color 150ms var(--ps-ease) var(--ps-arrive-delay);
  }
  /* The game page's menu (reference image 4): white items 41 px tall,
     5 px apart; the open one in the ring colour with a short line. */
  .ring {
    gap: 5px;
  }
  .ring button {
    height: 41px;
    padding: 0 14px;
    border-width: 2px;
    color: var(--ps-text);
    font-size: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    white-space: nowrap;
  }
  .ring button[aria-current="page"] {
    border-color: var(--ring);
  }
  .ring button[aria-current="page"]::after {
    content: "";
    flex: 0 1 40px;
    min-width: 12px;
    height: 2px;
    border-radius: 1px;
    background: rgba(255, 255, 255, 0.35);
  }
  .ring button:focus {
    background: rgba(255, 255, 255, 0.1);
    border-color: var(--ring);
  }
</style>
