<script lang="ts">
  import { play } from "./sound";
  import "./console.css";

  // A row with an on/off switch at its right. Cross (Enter) or a click flips
  // it. Off: an outlined pill, knob left (as the keyboard's "Hide Password");
  // on: blue, knob right. The knob stretches as it travels and settles with
  // a small overshoot (assumed). Disabled: dim, as a row that cannot be
  // chosen now, and the highlight passes over it.
  let {
    label,
    description = null,
    checked = $bindable(false),
    disabled = false,
    onchange,
  }: {
    label: string;
    description?: string | null;
    checked?: boolean;
    disabled?: boolean;
    onchange?: (checked: boolean) => void;
  } = $props();

  let moving = $state(false);

  function flip() {
    checked = !checked;
    play(checked ? "on" : "off");
    moving = true;
    setTimeout(() => (moving = false), 260);
    onchange?.(checked);
  }
</script>

<button
  type="button"
  class="ps-row ps-hl"
  data-nav
  data-nav-quiet
  role="switch"
  aria-checked={checked}
  {disabled}
  onclick={flip}
>
  <span class="ps-label">
    <span>{label}</span>
    {#if description}<span class="ps-reveal"><span><span>{description}</span></span></span>{/if}
  </span>
  <span class="switch" class:on={checked} class:moving aria-hidden="true"
    ><span class="knob"></span></span
  >
</button>

<style>
  .switch {
    flex: 0 0 auto;
    position: relative;
    width: 40px;
    height: 22px;
    border-radius: 11px;
    box-sizing: border-box;
    border: 1.5px solid rgba(255, 255, 255, 0.55);
    transition:
      background 200ms var(--ps-ease),
      border-color 200ms var(--ps-ease),
      box-shadow 200ms var(--ps-ease);
  }
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 13px;
    height: 13px;
    border-radius: 7px;
    background: rgba(255, 255, 255, 0.7);
    transition:
      transform 260ms var(--ps-spring),
      width 260ms var(--ps-ease),
      background 200ms var(--ps-ease);
  }
  button:disabled .switch {
    opacity: 0.45;
  }
  .switch.moving .knob {
    width: 18px;
  }
  .switch.on {
    background: var(--ps-blue);
    border-color: var(--ps-blue);
    box-shadow: 0 0 12px rgba(47, 111, 224, 0.45);
  }
  .switch.on .knob {
    background: #fff;
    transform: translateX(18px);
  }
  .switch.on.moving .knob {
    transform: translateX(13px);
  }
</style>
