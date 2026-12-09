<script lang="ts">
  import { untrack } from "svelte";
  import IconChevronLeft from "@tabler/icons-svelte/icons/chevron-left";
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
  import { serverPage } from "./server/page.svelte";

  // Server (I1 to I3), in two levels as the console's settings: first the
  // servers, your own included, each a row with its state; choosing one
  // replaces the list with that server's page (its actions, its details,
  // then its live log, or the launcher's log of it), and "Add a Server"
  // with the form. Circle on a server's page goes back to the list. Play,
  // World, Profile and Logs all use the server in use.
  let entry = $derived(inUseEntry(servers.list));
  let shownId = $derived(servers.shown);
  let shownEntry = $derived(servers.list.servers.find((s) => s.id === shownId) ?? null);
  let shownInUse = $derived(shownId === servers.inUse);
  let running = $derived(isLive(session.status?.state));
  let logName = $derived(shownEntry ? shownEntry.name : "This PC");

  // The section opens on the list.
  serverPage.open = false;
  let deeper = $derived(serverPage.open || servers.adding);

  function up() {
    servers.adding = false;
    serverPage.open = false;
  }

  // Circle on a server's page goes up to the list, as a deeper settings
  // page does; a dialog or keyboard over it closes first by itself.
  function circle(event: KeyboardEvent) {
    if (!deeper || event.defaultPrevented) return;
    if (event.key !== "Escape" && event.key !== "Backspace") return;
    const el = event.target as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA"].includes(el.tagName))) return;
    if (document.querySelectorAll("[data-nav-scope]").length > 1) return;
    event.preventDefault();
    up();
  }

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

<svelte:window onkeydowncapture={circle} />

<div class="server">
  {#if !deeper}
    <div class="ps-enter">
      <Notice
        >{entry
          ? `Play starts the game on this PC and connects it to ${entry.name}.`
          : "Play, World, Profile and Logs use the server in use."}</Notice
      >
      {#if servers.busy || session.switching}
        <p class="busy" role="status">{session.switching ?? servers.busy}</p>
      {/if}
      {#if servers.error}
        <Notice kind="warn">{servers.error}</Notice>
      {/if}
      <ServerList {now} />
    </div>
  {:else}
    <div class="ps-enter">
      <Row label="All Servers" value={servers.adding ? "Add a Server" : logName} onclick={up}>
        {#snippet icon()}<IconChevronLeft size={20} stroke={1.8} />{/snippet}
      </Row>
      {#if servers.busy || session.switching}
        <p class="busy" role="status">{session.switching ?? servers.busy}</p>
      {/if}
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
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    height: 260px;
    margin: 6px 14px;
  }
</style>
