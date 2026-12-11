<script lang="ts">
  import ClosePrompt from "./components/ClosePrompt.svelte";
  import { session } from "./state/session.svelte";

  // Questions this game asks over the whole window: what closing the
  // launcher does while its shared server runs.
</script>

{#if session.closeAsk}<ClosePrompt />{/if}
