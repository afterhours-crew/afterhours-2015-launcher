<script lang="ts" generics="T extends string">
  import Tick from "./Tick.svelte";
  import { play } from "./sound";
  import "./console.css";

  // A row of colour bubbles, as the console's theme and colour choices:
  // round swatches side by side, scrolling sideways when they do not fit.
  // Left and right move the highlight (a white ring that grows the bubble a
  // little); Cross (Enter) or a click picks one, which gets a tick.
  let {
    options,
    value = $bindable(),
    label,
    onchange,
  }: {
    options: { value: T; label: string; color: string }[];
    value: T;
    label: string;
    onchange?: (value: T) => void;
  } = $props();

  function pick(next: T) {
    if (next === value) return;
    value = next;
    play("select");
    onchange?.(next);
  }
</script>

<div class="picker" role="radiogroup" aria-label={label} data-nav-group data-nav-current>
  {#each options as option (option.value)}
    <button
      type="button"
      class="bubble"
      data-nav
      data-nav-quiet
      role="radio"
      aria-checked={option.value === value}
      aria-label={option.label}
      style="--bubble: {option.color}"
      onclick={() => pick(option.value)}
    >
      {#if option.value === value}<span class="tick"><Tick size={20} /></span>{/if}
    </button>
  {/each}
</div>

<style>
  .picker {
    flex-shrink: 0;
    display: flex;
    gap: 14px;
    /* Room for the highlight ring, inside the scroll box. */
    padding: 10px 18px 12px;
    overflow-x: auto;
    scroll-padding-inline: 18px;
    scrollbar-width: none;
  }
  .picker::-webkit-scrollbar {
    display: none;
  }
  .bubble {
    position: relative;
    flex: 0 0 auto;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--bubble);
    color: #fff;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
    transition: transform 200ms var(--ps-spring);
  }
  /* The highlight: a white ring a little off the bubble, arriving after a
     beat, with the light travelling round it as on every highlight. */
  .bubble::after {
    content: "";
    position: absolute;
    inset: -6px;
    border-radius: 50%;
    padding: 2px;
    opacity: 0;
    pointer-events: none;
    background: conic-gradient(
      from var(--ps-angle),
      rgba(255, 255, 255, 0.75) 0deg,
      rgba(255, 255, 255, 0.75) 200deg,
      #fff 265deg,
      rgba(255, 255, 255, 0.75) 330deg
    );
    -webkit-mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    mask-composite: exclude;
  }
  .bubble:focus {
    transform: scale(1.08);
  }
  .bubble:focus::after {
    opacity: 1;
    transition: opacity var(--ps-arrive) var(--ps-ease) var(--ps-arrive-delay);
    animation: ps-bubble-lap 4s linear infinite;
  }
  @keyframes ps-bubble-lap {
    to {
      --ps-angle: 360deg;
    }
  }
  .tick {
    width: 20px;
    height: 20px;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
  }
  @media (prefers-reduced-motion: reduce) {
    .bubble {
      transition: none;
    }
    .bubble:focus::after {
      animation: none;
    }
  }
</style>
