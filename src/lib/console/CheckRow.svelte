<script lang="ts">
  import Tick from "./Tick.svelte";
  import { play } from "./sound";
  import "./console.css";

  // A row with a check box at its left. Cross (Enter) or a click ticks it;
  // the box fills and the check mark draws itself in.
  let {
    label,
    description = null,
    checked = $bindable(false),
  }: { label: string; description?: string | null; checked?: boolean } = $props();

  function flip() {
    checked = !checked;
    play(checked ? "on" : "off");
  }
</script>

<button
  type="button"
  class="ps-row ps-hl"
  data-nav
  data-nav-quiet
  role="checkbox"
  aria-checked={checked}
  onclick={flip}
>
  <span class="box" class:on={checked} aria-hidden="true">
    {#if checked}<Tick size={18} />{/if}
  </span>
  <span class="ps-label">
    <span>{label}</span>
    {#if description}<span class="ps-reveal"><span><span>{description}</span></span></span>{/if}
  </span>
</button>

<style>
  .box {
    flex: 0 0 auto;
    width: 22px;
    height: 22px;
    box-sizing: border-box;
    border-radius: 4px;
    border: 1.5px solid rgba(255, 255, 255, 0.6);
    display: grid;
    place-items: center;
    color: #fff;
    transition:
      background 160ms var(--ps-ease),
      border-color 160ms var(--ps-ease),
      transform 220ms var(--ps-spring);
  }
  .box.on {
    background: var(--ps-blue);
    border-color: var(--ps-blue);
    animation: pop 240ms var(--ps-spring);
  }
  @keyframes pop {
    40% {
      transform: scale(1.18);
    }
  }
</style>
