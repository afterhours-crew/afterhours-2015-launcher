<script lang="ts">
  import { inTauri } from "$lib/api/tauri";
  import { diagnosticReport } from "$lib/state/diagnostics";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  let { game }: { game?: string } = $props();
  let copyStatus = $state("");
  async function copyDiagnostics(failed: boolean) {
    try {
      const report = await diagnosticReport(
        failed ? "launch" : undefined,
        failed ? game : undefined,
      );
      if (!report) {
        copyStatus = failed ? "No failed launch recorded." : "No diagnostics recorded.";
        return;
      }
      await navigator.clipboard.writeText(report);
      copyStatus = "Copied to clipboard.";
    } catch {
      copyStatus = "Could not copy diagnostics.";
    }
  }
</script>

{#if inTauri}
  <Row label="Copy last failed launch" onclick={() => copyDiagnostics(true)} />
  <Row label="Copy launcher diagnostics" onclick={() => copyDiagnostics(false)} />
  {#if copyStatus}<Notice>{copyStatus}</Notice>{/if}
{/if}
