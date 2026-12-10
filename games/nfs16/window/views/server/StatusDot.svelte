<script lang="ts">
  import type { Dot } from "../../state/serverpicker";

  // A server's status as a small coloured dot: ready green, warn amber,
  // info blue. Rides on a row's icon or before a word.
  let { dot }: { dot: Dot } = $props();

  const colours = {
    ready: "var(--status-ready)",
    warn: "var(--status-warn)",
    info: "var(--status-info)",
  };
</script>

{#if dot}<span class="dot" style="background: {colours[dot]}" aria-hidden="true"></span>{/if}

<style>
  .dot {
    display: inline-block;
    flex: 0 0 auto;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
</style>
