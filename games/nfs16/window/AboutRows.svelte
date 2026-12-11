<script lang="ts">
  import { openUrl } from "$lib/api/tauri";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { api } from "./api/tauri";
  import { session } from "./state/session.svelte";

  // This game's rows on the launcher's Settings → About: the server this
  // build bundles for it, as the files on disk say, for troubleshooting;
  // then what can be done about it.
  let server = $derived(session.info?.server ?? null);
  let folderError = $state<string | null>(null);
  let refreshing = $state(false);

  let integrity = $derived.by(() => {
    if (!server) return null;
    if (server.source === "override") return "Development override (AFTERHOURS_EXE)";
    if (server.matches_pin === true) return "Matches the pin";
    if (server.matches_pin === false) return "Differs from the pin · reinstall";
    return "Not found";
  });

  async function refresh() {
    refreshing = true;
    await session.refreshInfo();
    refreshing = false;
  }
  async function openBackups() {
    folderError = null;
    try {
      await api.openFolder("backups");
    } catch (e) {
      folderError = String(e instanceof Error ? e.message : e);
    }
  }
</script>

{#if server}
  <InfoRow label="Bundled Server" value={server.pinned_tag} mono />
  <InfoRow label="Server Reports" value={server.version_line} mono />
  <InfoRow label="Server File" value={integrity} />
  <InfoRow
    label="Capabilities"
    value={server.capabilities
      ? server.capabilities.join(", ") || "none"
      : "not reported by this server"}
    stack
  />
  <InfoRow label="Pinned SHA-256" value={server.pinned_sha256} mono stack />
  <InfoRow label="Server Path" value={server.path} mono stack />
  {#if server.error}<Notice kind="warn">{server.error}</Notice>{/if}
{/if}
<Row label="Check Again" disabled={refreshing} onclick={refresh} />
<Row label="Open Backups" chevron onclick={openBackups} />
{#if server}
  <Row
    label="Server Release"
    value="GitHub"
    chevron
    onclick={() =>
      void openUrl(`https://github.com/${server.repository}/releases/tag/${server.pinned_tag}`)}
  />
{/if}
{#if folderError}<Notice kind="warn">{folderError}</Notice>{/if}
