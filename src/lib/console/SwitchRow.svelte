<script lang="ts">
  import "./console.css";

  // A row with an on/off switch at its right. Cross (Enter) or a click flips
  // it. Off: an outlined pill, knob left (as the keyboard's "Hide Password");
  // on: blue, knob right.
  let {
    label,
    description = null,
    checked = $bindable(false),
    onchange,
  }: {
    label: string;
    description?: string | null;
    checked?: boolean;
    onchange?: (checked: boolean) => void;
  } = $props();

  function flip() {
    checked = !checked;
    onchange?.(checked);
  }
</script>

<button type="button" class="ps-row" data-nav role="switch" aria-checked={checked} onclick={flip}>
  <span class="ps-label">
    <span>{label}</span>
    {#if description}<span class="ps-desc">{description}</span>{/if}
  </span>
  <span class="switch" class:on={checked} aria-hidden="true"><span class="knob"></span></span>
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
      background 160ms var(--ps-ease),
      border-color 160ms var(--ps-ease);
  }
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.7);
    transition: transform 160ms var(--ps-ease);
  }
  .switch.on {
    background: var(--ps-blue);
    border-color: var(--ps-blue);
  }
  .switch.on .knob {
    background: #fff;
    transform: translateX(18px);
  }
</style>
