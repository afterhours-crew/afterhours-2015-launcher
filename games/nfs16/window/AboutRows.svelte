<script lang="ts">
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { api } from "./api/tauri";

  // This game's rows on the launcher's Settings → About. Its server, where
  // it came from and what it reports are on Settings → Components.
  let folderError = $state<string | null>(null);

  async function openBackups() {
    folderError = null;
    try {
      await api.openFolder("backups");
    } catch (e) {
      folderError = String(e instanceof Error ? e.message : e);
    }
  }
</script>

<Row
  label="Open Backups"
  description="The copies of your saves made before the server changed."
  chevron
  onclick={openBackups}
/>
{#if folderError}<Notice kind="warn">{folderError}</Notice>{/if}
