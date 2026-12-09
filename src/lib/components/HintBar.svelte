<script lang="ts">
  import KeyCap from "./KeyCap.svelte";

  // The keys that work on this screen, along the bottom edge, as a console
  // shows its buttons. A hint with an action is also a button for the mouse.
  let { hints }: { hints: { key: string; label: string; action?: (() => void) | null }[] } =
    $props();
</script>

<footer aria-label="Keys">
  {#each hints as hint (hint.key)}
    {#if hint.action}
      <button type="button" class="hint" onclick={hint.action}
        ><KeyCap label={hint.key} />{hint.label}</button
      >
    {:else}
      <span class="hint"><KeyCap label={hint.key} />{hint.label}</span>
    {/if}
  {/each}
</footer>

<style>
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 34px;
    padding: 10px 67px 33px;
    font-size: 11px;
    color: var(--ink);
  }
  .hint {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 24px;
    color: var(--ink);
    font-size: 11px;
  }
  button.hint:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
