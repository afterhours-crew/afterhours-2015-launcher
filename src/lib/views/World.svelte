<script lang="ts">
  import { untrack } from "svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Select from "$lib/console/Select.svelte";
  import { featureReady } from "$lib/state/capabilities";
  import { current, records } from "$lib/state/records.svelte";
  import { session } from "$lib/state/session.svelte";
  import {
    rivalField,
    rivalHelp,
    trafficRow,
    worldLock,
    worldTiming,
    worldUpcoming,
  } from "$lib/state/world";

  // World (H5), one column. Traffic is a multiple of the game's own amount
  // and roaming rivals a number, saved with the server's `settings` command.
  // A server that reports `live` applies a save to the running session
  // within about a second; an older one keeps the values a session started
  // with, so there the controls rest while one runs. Whatever is planned but
  // not usable yet stays in view, marked as coming in a future update:
  // traffic steps above the server's limit, cops, and without the server's
  // `world-settings` the traffic and rival rows themselves.
  let reported = $derived(featureReady(session.info?.server, "traffic"));
  let load = $derived(records.world);
  let world = $derived(current(load));
  let traffic = $derived(world ? trafficRow(world) : null);
  let rivals = $derived(world ? rivalField(world) : null);
  let locked = $derived(worldLock(session.status, world));
  let upcoming = $derived(worldUpcoming(reported, world));
  let failure = $state<string | null>(null);

  $effect(() => {
    if (reported) untrack(() => void records.loadWorld());
  });

  // Roaming rivals as a dropdown: Auto (the game's own number), then 0 to
  // the maximum; a cap saved above it elsewhere shows as it is.
  let rivalOptions = $derived.by(() => {
    if (!rivals) return [];
    const options = [{ value: "original", label: "Auto (Game's Own)" }];
    for (let n = 0; n <= rivals.max; n++) {
      options.push({ value: String(n), label: n === 0 ? "Off" : String(n) });
    }
    if (rivals.value !== null && rivals.value > rivals.max) {
      options.push({ value: String(rivals.value), label: String(rivals.value) });
    }
    return options;
  });
  let rivalValue = $derived(rivals?.value == null ? "original" : String(rivals.value));
  let trafficHelp =
    "How many cars your server spawns around you, as a multiple of the game's own amount (Default). More than Default costs game performance.";

  async function save(row: "traffic" | "rivals", value: string) {
    failure = await records.saveWorld(row, value);
  }
</script>

{#if reported}<Notice>{worldTiming(world)}</Notice>{/if}

{#if reported && !traffic && load.kind === "error"}
  <Notice kind="warn">Could not read your settings: {load.message}</Notice>
  <Row label="Try Again" onclick={() => records.loadWorld()} />
{:else if reported && !traffic}
  <Notice>Reading your settings…</Notice>
{:else}
  <div class="ps-section">Your server's city</div>
  {#if traffic}
    <Select
      label="Traffic"
      description={trafficHelp}
      options={traffic.options.map((o) => ({
        value: o.value,
        label: o.upcoming ? `${o.label} · coming` : o.label,
        disabled: o.upcoming,
      }))}
      value={traffic.selected}
      disabled={locked !== null}
      onchange={(value) => save("traffic", value)}
    />
  {:else}
    <Row label="Traffic" description={trafficHelp} value="Coming in a future update" disabled />
  {/if}
  {#if rivals}
    <Select
      label="Roaming Rivals"
      description={rivalHelp(world)}
      options={rivalOptions}
      value={rivalValue}
      disabled={locked !== null}
      onchange={(value) => save("rivals", value)}
    />
  {:else}
    <Row label="Roaming Rivals" value="Coming in a future update" disabled />
  {/if}
  <Row label="Cops" value="Coming in a future update" disabled />
  {#if locked && traffic}<Notice>{locked}</Notice>{/if}
  {#if failure}<Notice kind="warn">Not saved: {failure}</Notice>{/if}
{/if}

{#if upcoming}<Notice>Coming in a future update: {upcoming}</Notice>{/if}
