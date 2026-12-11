<script lang="ts">
  import "./console.css";

  // A button, as the console's "OK": rounded and translucent; highlighted,
  // it turns white with dark text. Cross (Enter) or a click presses it, and
  // it dips as it is pressed. Buttons are the only items that press in:
  // fields and rows do not.
  let {
    label,
    wide = false,
    primary = false,
    small = false,
    disabled = false,
    onclick,
  }: {
    label: string;
    wide?: boolean;
    /** Where the highlight lands when its screen opens. */
    primary?: boolean;
    /** The small size, inside notifications and cards. */
    small?: boolean;
    disabled?: boolean;
    onclick?: () => void;
  } = $props();

  let pressing = $state(false);
</script>

<button
  type="button"
  class:wide
  class:small
  class:pressing
  data-nav
  data-nav-default={primary || undefined}
  {disabled}
  onclick={() => {
    pressing = false;
    requestAnimationFrame(() => (pressing = true));
    setTimeout(() => (pressing = false), 200);
    onclick?.();
  }}>{label}</button
>

<style>
  button {
    position: relative;
    min-width: 160px;
    flex-shrink: 0;
    height: var(--ps-button-height);
    padding: 0 28px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.12);
    color: var(--ps-text);
    font-size: var(--ps-button-font);
    font-weight: 500;
    transition:
      transform 160ms var(--ps-ease),
      box-shadow 160ms var(--ps-ease);
  }
  button.small {
    min-width: 0;
    height: 32px;
    padding: 0 14px;
    border-radius: 8px;
    font-size: 13px;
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
  button.pressing {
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
