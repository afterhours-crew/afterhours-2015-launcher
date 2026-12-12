<script lang="ts">
  import type { GameSaveData } from "$lib/games/module";
  import Dialog from "./Dialog.svelte";
  import Notice from "./Notice.svelte";
  import Row from "./Row.svelte";

  let { save, gameName }: { save?: GameSaveData | null; gameName: string } = $props();
  let confirm = $state<GameSaveData | null>(null);
  let busy = $state(false);
  let note = $state<{ kind: "done" | "warn"; text: string } | null>(null);

  async function run(target: GameSaveData, operation: "open" | "copy" | "delete") {
    confirm = null;
    if (busy || target.id !== save?.id || (operation !== "open" && save.readOnly)) return;
    busy = true;
    note = null;
    try {
      if (operation === "open") await target.openFolder();
      if (operation === "copy") {
        const path = await target.saveCopy();
        if (path) note = { kind: "done", text: `Saved a copy of ${target.name} in ${path}` };
      }
      if (operation === "delete") {
        await target.deleteSave();
        note = { kind: "done", text: `Deleted saved data for ${target.name}.` };
      }
    } catch (e) {
      note = { kind: "warn", text: String(e instanceof Error ? e.message : e) };
    } finally {
      busy = false;
    }
  }
</script>

{#if save}
  {@const target = save}
  <Row label="Open save folder" disabled={busy} chevron onclick={() => void run(target, "open")} />
  <Row
    label="Save a copy"
    disabled={busy || !!save.readOnly}
    chevron
    onclick={() => void run(target, "copy")}
  />
  <Row
    label="Delete saved data"
    disabled={busy || !!save.readOnly}
    onclick={() => (confirm = target)}
  />
  {#if save.readOnly}<Notice>{save.readOnly}</Notice>{/if}
{/if}
{#if note}<Notice kind={note.kind}>{note.text}</Notice>{/if}
{#if confirm && confirm.id === save?.id}
  {@const target = confirm}
  <Dialog
    title="Delete saved data?"
    buttons={[
      { label: "Cancel", action: () => (confirm = null) },
      { label: "Delete", action: () => void run(target, "delete") },
    ]}
    onCancel={() => (confirm = null)}
  >
    This permanently deletes {target.name}’s saved data for {gameName}. {target.deleteNote}
  </Dialog>
{/if}
