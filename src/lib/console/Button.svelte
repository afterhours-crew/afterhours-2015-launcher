<script lang="ts">
  import "./console.css";

  // A button, as the console's "OK": rounded and translucent; highlighted,
  // it turns white with dark text. Cross (Enter) or a click presses it.
  let {
    label,
    wide = false,
    disabled = false,
    onclick,
  }: { label: string; wide?: boolean; disabled?: boolean; onclick?: () => void } = $props();
</script>

<button type="button" class:wide data-nav {disabled} {onclick}>{label}</button>

<style>
  button {
    min-width: 160px;
    height: 48px;
    padding: 0 28px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.12);
    color: var(--ps-text);
    font-size: 17px;
    font-weight: 500;
    transition:
      background 120ms var(--ps-ease),
      color 120ms var(--ps-ease),
      transform 120ms var(--ps-ease);
  }
  button.wide {
    min-width: 260px;
  }
  button:focus {
    background: #fff;
    color: #111;
    transform: scale(1.03);
  }
  button:disabled {
    color: var(--ps-dim);
    background: rgba(255, 255, 255, 0.06);
  }
</style>
