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
    position: relative;
    min-width: 160px;
    height: 48px;
    padding: 0 28px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.12);
    color: var(--ps-text);
    font-size: 17px;
    font-weight: 500;
    transition:
      transform 160ms var(--ps-ease),
      box-shadow 160ms var(--ps-ease);
  }
  button.wide {
    min-width: 260px;
  }
  button:focus {
    background: #fff;
    color: #111;
    transform: scale(1.04);
    box-shadow: 0 8px 30px rgba(255, 255, 255, 0.16);
    transition:
      background 140ms var(--ps-ease) var(--ps-arrive-delay),
      color 140ms var(--ps-ease) var(--ps-arrive-delay),
      transform 260ms var(--ps-spring),
      box-shadow 260ms var(--ps-ease);
  }
  button:global(.ps-press) {
    animation: dip 170ms var(--ps-ease);
  }
  @keyframes dip {
    40% {
      transform: scale(0.95);
    }
  }
  button:disabled {
    color: var(--ps-dim);
    background: rgba(255, 255, 255, 0.06);
  }
</style>
