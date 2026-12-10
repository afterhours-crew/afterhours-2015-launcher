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
  <span class="mark">
    {#if input.mode === "pad" && PAD[key]}
      <span class="pad">
        {#each PAD[key]! as button (button)}<PadButton {button} family={input.family} />{/each}
      </span>
    {:else}
      <KeyCap label={key} />
    {/if}
  </span>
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
    padding: 10px 67px 30px;
    font-size: 14px;
    color: var(--ink);
  }
  .hint {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 30px;
    color: var(--ink);
    font-size: 14px;
  }
  /* The key and button marks, drawn at the hints' old size, scaled with
     the text so they keep their proportions. */
  .mark {
    display: inline-flex;
    zoom: 1.3;
  }
  button.hint:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
