<script lang="ts">
  import { api, openUrl } from "$lib/api/tauri";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { session } from "$lib/state/session.svelte";
  import { RELEASES_URL } from "$lib/state/updates";

  // About this build: the launcher and the server it bundles, as the files
  // on disk say, for troubleshooting; then what can be done about them.
  let info = $derived(session.info);
  let server = $derived(info?.server ?? null);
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

{#if !info}
  <Notice>Versions show in the desktop window. This is the browser preview.</Notice>
{:else}
  <div class="ps-section">This build</div>
  <InfoRow
    label="Launcher"
    value="{info.launcher_version}{info.debug_build ? ' · development build' : ''}"
  />
  <InfoRow label="Bundled Server" value={server?.pinned_tag ?? null} mono />
  <InfoRow label="Server Reports" value={server?.version_line ?? null} mono />
  <InfoRow label="Server File" value={integrity} />
  <InfoRow
    label="Capabilities"
    value={server?.capabilities
      ? server.capabilities.join(", ") || "none"
      : "not reported by this server"}
    stack
  />
  <InfoRow label="Pinned SHA-256" value={server?.pinned_sha256 ?? null} mono stack />
  <InfoRow label="Server Path" value={server?.path ?? null} mono stack />
  {#if server?.error}<Notice kind="warn">{server.error}</Notice>{/if}
{/if}

<div class="ps-section">Actions</div>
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
<Row label="Launcher Releases" value="GitHub" chevron onclick={() => void openUrl(RELEASES_URL)} />
{#if folderError}<Notice kind="warn">{folderError}</Notice>{/if}
