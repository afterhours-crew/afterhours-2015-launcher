<script lang="ts" generics="T extends string">
  import type { Snippet } from "svelte";
  import Tick from "./Tick.svelte";
  import "./console.css";

  // Large cards for one choice among a few, as the console's "Power Options
  // for Rest Mode": an icon and a label, ✓ on the chosen card, and the
  // highlighted card's details under the row. Cross chooses.
  let {
    options,
    value = $bindable(),
    label,
    icon,
  }: {
    options: { value: T; label: string; details: string[] }[];
    value: T;
    label: string;
    icon: Snippet<[T]>;
  } = $props();

  let lit: T | null = $state(null);
  let detail = $derived(options.find((o) => o.value === (lit ?? value)));
</script>

<div class="cards" role="radiogroup" aria-label={label}>
  {#each options as option (option.value)}
    <button
      type="button"
      class="card ps-hl"
      data-nav
      role="radio"
      aria-checked={value === option.value}
      onfocus={() => (lit = option.value)}
      onclick={() => (value = option.value)}
    >
      {#if value === option.value}<span class="tick"><Tick size={22} /></span>{/if}
      <span class="art" aria-hidden="true">{@render icon(option.value)}</span>
      <span class="name">{option.label}</span>
    </button>
  {/each}
</div>
{#if detail}
  {#key detail.value}
    <ul class="details">
      {#each detail.details as line (line)}<li>{line}</li>{/each}
    </ul>
  {/key}
{/if}

<style>
  .cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .card {
    position: relative;
    height: 170px;
    border-radius: 8px;
    background: linear-gradient(rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.03));
    color: var(--ps-soft);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 14px;
    padding-bottom: 18px;
  }
  .card:focus {
    color: var(--ps-text);
    background: linear-gradient(rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.06));
  }
  .art {
    transition: transform 260ms var(--ps-spring);
  }
  .card:focus .art {
    transform: translateY(-4px) scale(1.08);
  }
  .tick {
    position: absolute;
    top: 12px;
    left: 12px;
    color: var(--ps-text);
  }

  .name {
    font-size: 17px;
  }
  .details {
    animation: ps-rise 220ms var(--ps-ease);
    margin: 14px 0 0;
    padding-left: 20px;
    max-width: 360px;
    color: var(--ps-soft);
    font-size: 14px;
    line-height: 1.5;
  }
</style>
