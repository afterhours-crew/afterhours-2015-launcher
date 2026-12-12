<script lang="ts" generics="T extends string | number">
  import type { Snippet } from "svelte";
  import "./console.css";

  let {
    label,
    items,
    highlighted = $bindable(),
    portrait,
    onchoose,
    disabled = false,
  }: {
    label: string;
    items: { id: T; label: string }[];
    highlighted: T;
    portrait: Snippet<[T]>;
    onchoose: (id: T) => void;
    disabled?: boolean;
  } = $props();
  let index = $derived(
    Math.max(
      0,
      items.findIndex((item) => item.id === highlighted),
    ),
  );
</script>

<div class="viewport" role="group" aria-label={label} data-nav-group>
  <div class="rail" style:--index={index}>
    {#each items as item (item.id)}
      <button
        type="button"
        class:current={item.id === highlighted}
        data-nav
        data-nav-default={item.id === highlighted || undefined}
        aria-label={item.label}
        {disabled}
        onfocus={() => (highlighted = item.id)}
        onclick={() => onchoose(item.id)}
      >
        <span class="portrait">{@render portrait(item.id)}</span>
        <span class="label">{item.label}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .viewport {
    width: 100%;
    overflow: clip;
    padding: 18px 0;
  }
  .rail {
    --step: 198px;
    display: flex;
    width: max-content;
    margin-left: 50%;
    transform: translateX(calc((-0.5 - var(--index)) * var(--step)));
    transition: transform var(--motion-base) var(--ease-out);
  }
  button {
    width: var(--step);
    display: grid;
    justify-items: center;
    gap: 20px;
    color: var(--ps-soft);
  }
  .portrait {
    display: grid;
    place-items: center;
    width: 132px;
    height: 132px;
    border-radius: 50%;
    background: var(--graphite-raised);
    transform: scale(0.8);
    transition: transform var(--motion-base) var(--ease-out);
  }
  .current .portrait {
    transform: none;
  }
  button:focus-visible .portrait,
  button:focus .portrait {
    outline: 2px solid var(--ps-text);
    outline-offset: 5px;
  }
  .label {
    max-width: 95%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 18px;
  }
  .current {
    color: var(--ps-text);
  }
</style>
