<script lang="ts">
  import IconDeviceDesktop from "@tabler/icons-svelte/icons/device-desktop";
  import IconPlus from "@tabler/icons-svelte/icons/plus";
  import IconServer from "@tabler/icons-svelte/icons/server";
  import { highlight } from "$lib/console/focus";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { formatDuration } from "$lib/state/format";
  import { isLive } from "$lib/state/launchbar";
  import { pickNote, rowStatus, thisPcRow } from "$lib/state/serverpicker";
  import { servers } from "$lib/state/servers.svelte";
  import { session } from "$lib/state/session.svelte";
  import StatusDot from "./StatusDot.svelte";

  // The servers (I1): this PC's own server first, then every saved one, each
  // a row with its name, what is known of it under it and a word plus a dot
  // on its icon. Choosing a row opens its details under the list; Use there
  // switches, and the one in use says "In use". "Add a Server" opens the
  // form in place of the details.
  let { now }: { now: number } = $props();

  let shared = $derived(session.settings.share_address !== null);
  let thisPcInUse = $derived(servers.inUse === null);
  // This PC's session is only known while it is the one followed.
  let thisPcStatus = $derived(thisPcInUse ? session.status : null);
  let thisPcRuns = $derived(thisPcInUse && isLive(session.status?.state));
  let own = $derived(thisPcRow(thisPcStatus, shared, thisPcInUse));
  let checked = $derived(
    servers.checking
      ? "Checking…"
      : servers.checkedAt
        ? `Checked ${formatDuration(now - servers.checkedAt.getTime())} ago`
        : "",
  );
  let note = $derived(pickNote(thisPcInUse, shared, thisPcRuns));

  // Closing the form or forgetting a server takes away the item that was
  // highlighted; the highlight then returns to the chosen row, so it never
  // disappears.
  let list: HTMLDivElement | undefined = $state();
  let started = false;
  $effect(() => {
    void servers.shown;
    void servers.adding;
    if (!started) {
      started = true;
      return;
    }
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      highlight(list?.querySelector<HTMLElement>(".chosen [data-nav]"));
    });
  });
</script>

<div class="list" bind:this={list}>
  <div class="ps-section">Servers{checked ? ` · ${checked}` : ""}</div>
  <div
    class="pick"
    class:chosen={servers.shown === null && !servers.adding}
    class:in-use={thisPcInUse}
  >
    <Row
      label="This PC"
      description={own.subline}
      value={own.word}
      disabled={servers.busy !== null}
      onclick={() => servers.browse(null)}
    >
      {#snippet icon()}<span class="glyph"
          ><IconDeviceDesktop size={22} stroke={1.6} />{#if own.dot}<span class="badge"
              ><StatusDot dot={own.dot} /></span
            >{/if}</span
        >{/snippet}
    </Row>
  </div>
  {#each servers.list.servers as entry (entry.id)}
    {@const row = rowStatus(
      entry,
      servers.healthOf(entry.id),
      servers.inUse === entry.id,
      new Date(now),
    )}
    <div
      class="pick"
      class:chosen={servers.shown === entry.id && !servers.adding}
      class:in-use={servers.inUse === entry.id}
    >
      <Row
        label={entry.name}
        description={row.subline}
        value={row.word}
        disabled={servers.busy !== null}
        onclick={() => servers.browse(entry.id)}
      >
        {#snippet icon()}<span class="glyph"
            ><IconServer size={22} stroke={1.6} />{#if row.dot}<span class="badge"
                ><StatusDot dot={row.dot} /></span
              >{/if}</span
          >{/snippet}
      </Row>
    </div>
  {/each}
  <div class="pick" class:chosen={servers.adding}>
    <Row
      label="Add a Server"
      description="With the pairing code from the other PC's Server screen."
      chevron
      disabled={servers.busy !== null}
      onclick={() => (servers.adding = true)}
    >
      {#snippet icon()}<IconPlus size={20} stroke={1.8} />{/snippet}
    </Row>
  </div>
  <Notice>{note}</Notice>
</div>

<style>
  .pick {
    position: relative;
  }
  /* The row whose details show under the list: a faint fill and a bar at
     its left edge. The highlight draws over it as on any row. */
  .chosen :global(.ps-row) {
    background-color: rgba(255, 255, 255, 0.04);
  }
  .chosen::before {
    content: "";
    position: absolute;
    left: 0;
    top: 12px;
    bottom: 12px;
    width: 3px;
    border-radius: 2px;
    background: var(--ps-text);
    z-index: 1;
    pointer-events: none;
  }
  /* The server in use: its word reads brighter than the others. */
  .in-use :global(.ps-value) {
    color: var(--ps-text);
    font-weight: 600;
  }
  .glyph {
    position: relative;
    display: grid;
    place-items: center;
    color: var(--ps-soft);
  }
  .badge {
    position: absolute;
    right: -3px;
    bottom: -2px;
    display: flex;
    border-radius: 50%;
    box-shadow: 0 0 0 2px rgba(20, 22, 28, 0.9);
  }
</style>
