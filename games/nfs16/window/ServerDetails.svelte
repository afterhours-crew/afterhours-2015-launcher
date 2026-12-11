<script lang="ts">
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { session } from "./state/session.svelte";

  // The server's own rows on Settings → Components, under what the launcher
  // knows of every component: what this server says of itself when asked,
  // for troubleshooting.
  let server = $derived(session.info?.server ?? null);
  let refreshing = $state(false);

  async function refresh() {
    refreshing = true;
    await session.refreshInfo();
    refreshing = false;
  }
</script>

{#if server}
  <InfoRow label="Server Reports" value={server.version_line ?? "Nothing"} mono />
  <InfoRow
    label="Capabilities"
    value={server.capabilities
      ? server.capabilities.join(", ") || "none"
      : "not reported by this server"}
    stack
  />
  {#if server.error}<Notice kind="warn">{server.error}</Notice>{/if}
{/if}
<Row label="Ask the Server Again" disabled={refreshing} onclick={refresh} />
