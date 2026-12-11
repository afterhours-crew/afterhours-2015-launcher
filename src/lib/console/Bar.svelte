<script lang="ts">
  import "./console.css";

  // A progress bar, as the console's under a download: a thin track that
  // fills from the left. With no known size (`value` null) a short light
  // travels along it instead. It is read out as progress; give it a label
  // saying of what.
  let {
    value,
    label,
  }: {
    /** How full, 0 to 1; `null` while the size is not known. */
    value: number | null;
    label: string;
  } = $props();

  let shown = $derived(value === null ? null : Math.max(0, Math.min(1, value)));
</script>

<div
  class="bar"
  class:unknown={shown === null}
  role="progressbar"
  aria-label={label}
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={shown === null ? undefined : Math.round(shown * 100)}
>
  <span class="fill" style:width={shown === null ? undefined : `${shown * 100}%`}></span>
</div>

<style>
  .bar {
    position: relative;
    height: 4px;
    border-radius: 2px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.16);
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 2px;
    background: var(--ps-text);
    transition: width 200ms linear;
  }
  .unknown .fill {
    width: 30%;
    animation: travel 1.4s var(--ps-ease) infinite;
  }
  @keyframes travel {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(340%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .fill {
      transition: none;
    }
    .unknown .fill {
      animation: none;
      width: 100%;
      opacity: 0.4;
    }
  }
</style>
