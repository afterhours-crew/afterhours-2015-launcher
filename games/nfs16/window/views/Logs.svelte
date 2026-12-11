<script lang="ts">
  import { untrack } from "svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Tabs from "$lib/console/Tabs.svelte";
  import "$lib/console/console.css";
  import { featureReady } from "../state/capabilities";
  import { logView } from "../state/logview.svelte";
  import { current, records } from "../state/records.svelte";
  import type { LogsSection } from "../nav";
  import { ID, go, openPage } from "../nav";
  import { session } from "../state/session.svelte";
  import { UPCOMING } from "$lib/state/upcoming";
  import DiagnosticReports from "$lib/views/DiagnosticReports.svelte";
  import Connections from "./logs/Connections.svelte";
  import Sessions from "./logs/Sessions.svelte";
  import Viewer from "./logs/Viewer.svelte";

  // Logs (H7) and the log viewer (H8), from `sessions --json`, and the
  // launcher's own connection log per server: three sub-pages under a tab
  // strip, `#/logs/sessions`, `#/logs/viewer` and `#/logs/connections`.
  // Without the `sessions` capability Sessions gives one note; the live log
  // of the server in use is on Server either way.
  let ready = $derived(featureReady(session.info?.server, "logs"));
  let list = $derived(current(records.sessions));
  let section = $derived.by<LogsSection>(() => {
    const page = openPage();
    return page === "viewer" || page === "connections" ? page : "sessions";
  });
  let tabs = $derived([
    { id: "sessions" as const, label: "Sessions" },
    { id: "viewer" as const, label: "Log Viewer", disabled: !ready || !logView.session },
    { id: "connections" as const, label: "Connections" },
  ]);

  $effect(() => {
    if (ready) untrack(() => void records.loadSessions());
  });
</script>

<div class="logs">
  <Tabs items={tabs} value={section} label="Logs" onselect={(id: LogsSection) => go("logs", id)} />
  <div class="page">
    {#key section}
      <div class="ps-enter">
        {#if section === "sessions"}
          <DiagnosticReports game={ID} />
        {/if}
        {#if section === "connections"}
          <Connections />
        {:else if !ready}
          <Notice
            >{UPCOMING}: earlier sessions, their files and what they say. The server in use shows
            its log live on Server.</Notice
          >
          <Row label="Open Server" chevron onclick={() => go("server")} />
          <Row label="Connections" chevron onclick={() => go("logs", "connections")} />
        {:else if !list}
          {#if records.sessions.kind === "error"}
            <Notice kind="warn">Could not list the sessions: {records.sessions.message}</Notice>
            <Row label="Try Again" onclick={() => records.loadSessions()} />
          {:else}
            <Notice>Reading the session folders…</Notice>
          {/if}
        {:else if section === "viewer"}
          <Viewer />
        {:else}
          <Sessions {list} />
        {/if}
      </div>
    {/key}
  </div>
</div>

<style>
  .logs {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding-top: 6px;
    color: var(--ps-text);
  }
  .page {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    padding: 0 8px 32px 0;
  }
</style>
