<script lang="ts">
  import { passive } from "$lib/console/passive";
  import { untrack } from "svelte";
  import { api } from "../../api/tauri";
  import type { OutputLine } from "../../api/types";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Select from "$lib/console/Select.svelte";
  import { consoleRow } from "../../state/logs";
  import { sampleMode } from "$lib/state/preview";
  import { parseConnectionLog } from "../../state/serverpicker";
  import { servers } from "../../state/servers.svelte";

  // Connections: the launcher's own log of what happened with each server
  // (picked, connected, refused, not reachable, stop sent, a game
  // started), one server at a time, newest last. The server in use opens
  // first.
  /** This PC's own server in the dropdown, whose values are strings. */
  const THIS_PC = "";

  let picked = $state<string | null | undefined>(undefined);
  let lines = $state<OutputLine[]>([]);
  let error = $state<string | null>(null);
  let loading = $state(false);

  let choices = $derived([
    { id: null, name: "This PC" },
    ...servers.list.servers.map((s) => ({ id: s.id, name: s.name })),
  ]);
  let shown = $derived(picked === undefined ? servers.list.in_use : picked);
  let name = $derived(choices.find((c) => c.id === shown)?.name ?? "This PC");
  let options = $derived(choices.map((c) => ({ value: c.id ?? THIS_PC, label: c.name })));
  let rows = $derived(lines.map(consoleRow));

  async function load(id: string | null) {
    loading = true;
    error = null;
    try {
      if (sampleMode) {
        lines = parseConnectionLog(
          `${new Date().toISOString()}\tPicked ${name}\t\n${new Date().toISOString()}\tConnected to ${name}\t6 ms\n`,
        );
        return;
      }
      lines = parseConnectionLog(await api.connectionLog(id));
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    const id = shown;
    untrack(() => void load(id));
  });
</script>

<div class="ps-section">Server</div>
<Select
  label="Server"
  description="Picking, connecting to and stopping a server is noted in its own log, newest last."
  {options}
  value={shown ?? THIS_PC}
  onchange={(value) => (picked = value === THIS_PC ? null : value)}
/>
<Row
  label="Refresh"
  value={loading ? "Reading…" : null}
  disabled={loading}
  onclick={() => load(shown)}
/>
{#if error}<Notice kind="warn">{error}</Notice>{/if}

<div class="ps-section">Connections · {name}</div>
{#if rows.length === 0}
  <Notice>Nothing yet. Picking, connecting to and stopping {name} will be noted here.</Notice>
{:else}
  <div class="block" role="log" aria-label="Connections · {name}" use:passive>
    {#each rows as row, i (i)}
      <div class="line">
        <span>{row.time}</span>
        <span class:warn={row.tone === "warn"} class:error={row.tone === "error"}>{row.level}</span>
        <span class="message"
          >{row.message}{#if row.detail}<span class="detail">{row.detail}</span>{/if}</span
        >
      </div>
    {/each}
  </div>
{/if}

<style>
  /* Not a control: a flat block of log lines on the slate. */
  .block {
    margin: 8px 18px;
    padding: 14px 16px;
    max-height: 420px;
    overflow: auto;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    color: var(--ps-soft);
    font-family: var(--font-mono);
    font-size: 13px;
    line-height: 1.6;
    font-variant-numeric: tabular-nums;
    user-select: text;
    -webkit-user-select: text;
  }
  .line {
    display: grid;
    grid-template-columns: 64px 74px minmax(0, 1fr);
    gap: 12px;
    align-items: baseline;
  }
  .message {
    min-width: 0;
    color: var(--ps-text);
    overflow-wrap: anywhere;
  }
  .detail {
    margin-left: 0.6em;
    color: var(--ps-soft);
  }
  .warn {
    color: #ffd772;
  }
  .error {
    color: #ff8a7a;
  }
</style>
