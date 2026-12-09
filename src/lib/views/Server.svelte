<script lang="ts">
  import { untrack } from "svelte";
  import IconFileText from "@tabler/icons-svelte/icons/file-text";
  import LogPanel from "$lib/components/LogPanel.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { isLive } from "$lib/state/launchbar";
  import { records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { inUseEntry } from "$lib/state/serverpicker";
  import { servers } from "$lib/state/servers.svelte";
  import { session } from "$lib/state/session.svelte";
  import AddServer from "./server/AddServer.svelte";
  import RemoteCard from "./server/RemoteCard.svelte";
  import ServerList from "./server/ServerList.svelte";
  import ThisPcCard from "./server/ThisPcCard.svelte";

  // Server (I1 to I3), one column: pick a server, your own included. The
  // list holds this PC's own server and every saved one; choosing a row
  // opens its details under the list, and Use there switches to it. Play,
  // World, Profile, Map and Logs all use the server in use. The details of
  // the server in use end with its live log; another server's end with the
  // launcher's log of it.
  let entry = $derived(inUseEntry(servers.list));
  let shownId = $derived(servers.shown);
  let shownEntry = $derived(servers.list.servers.find((s) => s.id === shownId) ?? null);
  let shownInUse = $derived(shownId === servers.inUse);
  let running = $derived(isLive(session.status?.state));
  let logName = $derived(shownEntry ? shownEntry.name : "This PC");

  // "Running for" and "Checked … ago" tick every second while shown.
  let now = $state(Date.now());
  $effect(() => {
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 1_000);
    return () => clearInterval(timer);
  });

  // Every saved server is checked while this screen is open.
  $effect(() => untrack(() => servers.watch()));
  $effect(() => {
    if (records.canProfile) untrack(() => void records.loadProfiles());
  });
  // A server looked at from another one shows the launcher's log of it.
  $effect(() => {
    const id = shownId;
    const inUse = shownInUse;
    if (!inUse) untrack(() => void servers.loadBrowseLog(id));
  });
</script>

<div class="server">
  <Notice
    >{entry
      ? `Play starts the game on this PC and connects it to ${entry.name}.`
      : "Play, World, Profile and Map use the server in use."}</Notice
  >
  {#if servers.busy || session.switching}
    <p class="busy" role="status">{session.switching ?? servers.busy}</p>
  {/if}
  {#if servers.error && !servers.adding && !shownEntry}
    <Notice kind="warn">{servers.error}</Notice>
  {/if}

  <ServerList {now} />

  {#if servers.adding}
    <AddServer />
  {:else}
    {#if shownEntry}
      <RemoteCard entry={shownEntry} {now} inUse={shownInUse} />
    {:else}
      <ThisPcCard {now} inUse={shownInUse} />
    {/if}

    <div class="ps-section">{shownInUse ? "Log" : "Connections"}</div>
    <div class="log">
      {#if shownInUse}
        <LogPanel
          title="Log · {logName}"
          lines={session.console}
          received={session.received}
          empty={running
            ? "Waiting for output…"
            : entry
              ? `Nothing yet. ${entry.name}'s log shows here while it answers.`
              : "Nothing yet. Serve starts your server here, and its log shows up as it runs."}
        />
      {:else}
        <LogPanel
          title="Connections · {logName}"
          lines={servers.browseLog}
          empty="Nothing yet. Using {logName}, connecting to it and stopping it will be noted here."
        />
      {/if}
    </div>
    <Row
      label="Open Logs"
      description="Earlier sessions and connections are in Logs."
      chevron
      onclick={() => router.go("logs", shownEntry ? "connections" : "sessions")}
    >
      {#snippet icon()}<IconFileText size={20} stroke={1.7} />{/snippet}
    </Row>
  {/if}
</div>

<style>
  /* The section scrolls inside the page's content column; the padding
     keeps the highlight's border light inside the scroll box. */
  .server {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    padding: 0 8px 32px 2px;
  }
  .busy {
    margin: 8px 18px;
    font-size: 15px;
    color: var(--ps-soft);
  }
  /* The log is a flat block: it scrolls inside itself and follows the
     newest line. */
  .log {
    display: flex;
    flex-direction: column;
    height: 300px;
    margin: 8px 18px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    overflow: hidden;
  }
  .log > :global(.log) {
    min-height: 0;
    border-radius: var(--ps-radius);
  }
  .log :global(.head) {
    border-bottom-color: var(--ps-line);
  }
</style>
