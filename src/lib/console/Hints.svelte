<script lang="ts">
  import Glyph from "./Glyph.svelte";

  // The buttons that work on this screen, bottom right, as on the console
  // ("⊗ Select ◯ Back"). Each is also a button for the mouse.
  let {
    hints,
  }: {
    hints: {
      glyph: "cross" | "circle" | "triangle" | "square" | "options";
      label: string;
      action?: () => void;
    }[];
  } = $props();
</script>

<div class="hints" aria-label="Buttons">
  {#each hints as hint (hint.label)}
    <button type="button" class="hint" tabindex="-1" onclick={hint.action}
      ><Glyph kind={hint.glyph} />{hint.label}</button
    >
  {/each}
</div>

<style>
  .hints {
    display: flex;
    gap: 22px;
  }
  .hint {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--ps-text, #fff);
    font-size: 13px;
  }
  .hint:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
