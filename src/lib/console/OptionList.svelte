<script lang="ts" generics="T extends string">
  import Tick from "./Tick.svelte";
  import "./console.css";

  // One choice among several, as the console's "Adjust 3D Audio Profile":
  // rows with a ✓ at the left of the chosen one, which draws itself in when
  // the choice moves. Cross (Enter) chooses.
  let {
    options,
    value = $bindable(),
    label,
  }: { options: { value: T; label: string }[]; value: T; label: string } = $props();
</script>

<div role="radiogroup" aria-label={label} class="list">
  {#each options as option (option.value)}
    <button
      type="button"
      class="ps-row ps-hl"
      data-nav
      role="radio"
      aria-checked={value === option.value}
      onclick={() => (value = option.value)}
    >
      <span class="tick" aria-hidden="true">
        {#if value === option.value}<Tick />{/if}
      </span>
      <span class="ps-label">{option.label}</span>
    </button>
  {/each}
</div>

<style>
  .list {
    display: flex;
    flex-direction: column;
  }
  .tick {
    flex: 0 0 auto;
    width: 22px;
    display: grid;
    place-items: center;
  }
</style>
