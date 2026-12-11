<script lang="ts">
  import KeyCap from "./KeyCap.svelte";
  import PadButton from "$lib/console/PadButton.svelte";
  import { input } from "$lib/console/input.svelte";
  import type { PadAction } from "$lib/console/pad";

  // The keys that work on this screen, along the bottom edge, as a console
  // shows its buttons. A hint with an action is also a button for the mouse.
  let { hints }: { hints: { key: string; label: string; action?: (() => void) | null }[] } =
    $props();

  // With a controller in hand the hints show its buttons instead of keys.
  type Mark = Exclude<PadAction, "up" | "down" | "left" | "right">;
  const PAD: Record<string, Mark[]> = {
    Enter: ["activate"],
    Esc: ["back"],
    O: ["options"],
    P: ["square"],
    T: ["triangle"],
    "Q E": ["previous", "next"],
  };
</script>

{#snippet mark(key: string)}
  {#if input.mode === "pad" && PAD[key]}
    <span class="pad">
      {#each PAD[key]! as button (button)}<PadButton {button} family={input.family} />{/each}
    </span>
  {:else}
    <KeyCap label={key} />
  {/if}
{/snippet}

<footer aria-label="Keys">
  {#each hints as hint (hint.key)}
    {#if hint.action}
      <button type="button" class="hint" onclick={hint.action}
        >{@render mark(hint.key)}{hint.label}</button
      >
    {:else}
      <span class="hint">{@render mark(hint.key)}{hint.label}</span>
    {/if}
  {/each}
</footer>

<style>
  .pad {
    display: inline-flex;
    gap: 3px;
  }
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
