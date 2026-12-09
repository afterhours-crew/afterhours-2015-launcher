<script lang="ts">
  import Glyph from "./Glyph.svelte";
  import type { PadAction } from "./pad";
  import type { PadFamily } from "./pad";

  // A controller's own mark for a button, in the hints and beside the tabs:
  // PlayStation's cross, circle, square and triangle, L1 and R1 and Options;
  // Xbox's A, B, X and Y in their colours, LB and RB and Menu.
  type Mark = Exclude<PadAction, "up" | "down" | "left" | "right">;
  let { button, family }: { button: Mark; family: PadFamily } = $props();

  const XBOX: Partial<Record<Mark, { letter: string; color: string }>> = {
    activate: { letter: "A", color: "#5dc64a" },
    back: { letter: "B", color: "#e8493f" },
    square: { letter: "X", color: "#3d8ff0" },
    triangle: { letter: "Y", color: "#f2c230" },
  };
  const PS: Partial<Record<Mark, "cross" | "circle" | "square" | "triangle" | "options">> = {
    activate: "cross",
    back: "circle",
    square: "square",
    triangle: "triangle",
    options: "options",
  };
  const SHOULDER: Record<PadFamily, Partial<Record<Mark, string>>> = {
    xbox: { previous: "LB", next: "RB" },
    playstation: { previous: "L1", next: "R1" },
  };
</script>

{#if SHOULDER[family][button]}
  <span class="shoulder" aria-hidden="true">{SHOULDER[family][button]}</span>
{:else if family === "playstation" && PS[button]}
  <Glyph kind={PS[button]!} />
{:else if family === "xbox" && XBOX[button]}
  <span class="face" style="color: {XBOX[button]!.color}" aria-hidden="true"
    >{XBOX[button]!.letter}</span
  >
{:else}
  <!-- Xbox's Menu: three lines in a disc. -->
  <span class="face menu" aria-hidden="true">
    <svg viewBox="0 0 16 16" width="10" height="10">
      <path d="M3 4.5 H13 M3 8 H13 M3 11.5 H13" />
    </svg>
  </span>
{/if}

<style>
  .face {
    display: inline-grid;
    place-items: center;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #1b1c20;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.35);
    font-family: var(--font-ui);
    font-size: 9px;
    font-weight: 800;
    line-height: 1;
  }
  .menu svg {
    stroke: #f2f2f3;
    stroke-width: 1.8;
    stroke-linecap: round;
    fill: none;
  }
  .shoulder {
    display: inline-grid;
    place-items: center;
    min-width: 22px;
    height: 13px;
    padding: 0 4px;
    box-sizing: border-box;
    border-radius: 4px 4px 6px 6px;
    background: rgba(255, 255, 255, 0.6);
    color: #1d1e21;
    font-family: var(--font-ui);
    font-size: 8px;
    font-weight: 800;
    line-height: 1;
  }
</style>
