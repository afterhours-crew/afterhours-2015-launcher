<script lang="ts" generics="T extends string">
  import "./console.css";

  // The category column of a settings page, as the console's: categories in
  // dim grey, the open one white; the highlighted one in a filled box.
  // Moving the highlight onto a category opens it, as on the console.
  let {
    items,
    value = $bindable(),
    label,
  }: { items: { id: T; label: string }[]; value: T; label: string } = $props();
</script>

<nav aria-label={label} data-nav-group data-nav-current>
  {#each items as item (item.id)}
    <button
      type="button"
      class="ps-hl"
      data-nav
      data-nav-default={item.id === value ? "" : undefined}
      aria-current={item.id === value ? "page" : undefined}
      onfocus={() => (value = item.id)}
      onclick={() => (value = item.id)}>{item.label}</button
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
</style>
