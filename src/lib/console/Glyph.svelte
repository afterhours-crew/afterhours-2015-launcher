<script lang="ts">
  // A controller button mark for key hints: cross, circle, triangle, square,
  // or the options button. Drawn as plain shapes in a small disc.
  let { kind }: { kind: "cross" | "circle" | "triangle" | "square" | "options" } = $props();
</script>

<span class="glyph" class:bar={kind === "options"} aria-hidden="true">
  <svg viewBox="0 0 16 16" width="16" height="16">
    {#if kind === "cross"}
      <path d="M5 5 L11 11 M11 5 L5 11" />
    {:else if kind === "circle"}
      <circle cx="8" cy="8" r="3.4" />
    {:else if kind === "triangle"}
      <path d="M8 4.4 L11.6 10.6 H4.4 Z" />
    {:else if kind === "square"}
      <rect x="4.8" y="4.8" width="6.4" height="6.4" />
    {:else}
      <path d="M6 5.5 H10 M6 8 H10 M6 10.5 H10" />
    {/if}
  </svg>
</span>

<style>
  .glyph {
    display: inline-grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.85);
    flex: 0 0 auto;
  }
  .glyph.bar {
    width: 12px;
    border-radius: 4px;
  }
  svg {
    fill: none;
    stroke: #1b1c20;
    stroke-width: 1.6;
    stroke-linejoin: round;
  }
</style>
