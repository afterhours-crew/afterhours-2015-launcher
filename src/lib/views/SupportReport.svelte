<script lang="ts">
  import { inTauri, invoke } from "$lib/api/tauri";
  import { flushDiagnostics } from "$lib/state/diagnostics";
  import Row from "$lib/console/Row.svelte";
  import Notice from "$lib/console/Notice.svelte";
  let { game }: { game?: string } = $props();
  let saving = $state(false);
  let saved = $state<{ name: string; sessions: number; partial: boolean } | null>(null);
  let error = $state("");
  async function create() {
    if (saving) return;
    saving = true;
    saved = null;
    error = "";
    try {
      await flushDiagnostics();
      saved = await invoke("save_support_report", { game: game ?? null });
    } catch (e) {
      error = "Could not save report. " + String(e instanceof Error ? e.message : e);
    } finally {
      saving = false;
    }
  }
  async function reveal() {
    try {
      await invoke("open_support_reports");
      error = "";
    } catch (e) {
      error = "Could not open the reports folder. " + String(e instanceof Error ? e.message : e);
    }
  }
</script>

{#if inTauri}
  <Row
    label={saving ? "Saving report…" : "Create support report"}
    description="Save launcher diagnostics and the latest three sessions to a ZIP."
    disabled={saving}
    onclick={create}
  />
  {#if saved}
    <Notice kind="done"
      >Report saved · {saved.sessions} {saved.sessions === 1 ? "session" : "sessions"}</Notice
    >
    {#if saved.partial}<Notice>Some logs were unavailable. See summary.txt in the ZIP.</Notice>{/if}
    <Row label="Show in folder" description={saved.name} chevron onclick={reveal} />
  {/if}
  {#if error}<Notice kind="warn">{error}</Notice>{/if}
{/if}
