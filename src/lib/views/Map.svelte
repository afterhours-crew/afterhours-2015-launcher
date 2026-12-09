<script lang="ts" module>
  import { ALL_LAYERS, type MapLayers } from "$lib/state/mapfeed";

  // Which layers show, kept while the window is open.
  const layers = $state<MapLayers>({ ...ALL_LAYERS });
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import MapCanvas from "$lib/components/MapCanvas.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import SwitchRow from "$lib/console/SwitchRow.svelte";
  import { featureReady } from "$lib/state/capabilities";
  import { isLive } from "$lib/state/launchbar";
  import { feedMarkers, feedRings, layerCounts, shownMarkers } from "$lib/state/mapfeed";
  import { current, records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { session } from "$lib/state/session.svelte";

  // Map (track 7): the game's own world map, decoded from the player's
  // installation by the server's `map-images` the first time the view opens.
  // A server with `map-feed` also reports where you, traffic and rivals are,
  // in the session's event stream; the newest frame becomes the markers and
  // the Layers switches pick what shows. Without it the layers list says the
  // live positions are coming.
  let ready = $derived(featureReady(session.info?.server, "map"));
  let live = $derived(featureReady(session.info?.server, "live-map"));
  let identity = $derived.by(() => {
    const driver = current(records.profile)?.identity;
    return driver?.display_name
      ? { persona_id: driver.persona_id, display_name: driver.display_name }
      : null;
  });
  let markers = $derived(live ? feedMarkers(session.mapFeed, identity) : []);
  let counts = $derived(layerCounts(markers));
  let shown = $derived(shownMarkers(markers, layers));
  let rings = $derived(live && layers.ring ? feedRings(session.mapFeed) : []);
  let playing = $derived(isLive(session.status?.state));
  let map = $derived(current(records.map));
  let load = $derived(records.map);
  let noContent = $derived(load.kind === "error" && load.exit === 4);
  let across = $derived(
    map?.world ? Math.round((map.world.max_x - map.world.min_x) / 100) / 10 : null,
  );

  $effect(() => {
    if (ready) untrack(() => void records.loadMap());
  });

  const LAYERS = [
    { key: "you", kind: "you", name: "You", hint: "Where you are and which way you face" },
    { key: "traffic", kind: "traffic", name: "Traffic", hint: "Every traffic car around you" },
    { key: "rivals", kind: "rival", name: "Rivals", hint: "Roaming rivals" },
    {
      key: "ring",
      kind: null,
      name: "Spawn Ring",
      hint: "Where traffic appears and clears, roughly",
    },
  ] as const;
</script>

{#if !ready}
  <Notice
    >Coming in a future update: a live map of your server, where you, traffic and rivals are right
    now.</Notice
  >
{:else}
  <div class="map" class:empty={!map} aria-label="Map of Ventura Bay" role="figure">
    {#if map}
      <MapCanvas report={map} markers={shown} {rings} />
    {:else if load.kind === "error"}
      <div class="state">
        {#if noContent}
          <p>The map is read from your game when your server first gets ready.</p>
          <p class="soft">Start your server once on Server, then come back.</p>
        {:else}
          <p>The map could not be read from your game.</p>
          <p class="soft reason">{load.message}</p>
        {/if}
      </div>
    {:else}
      <div class="state" role="status">
        <p>Preparing the map from your game…</p>
        <p class="soft">The first time takes about ten seconds.</p>
      </div>
    {/if}
  </div>

  {#if map}
    <p class="about">
      {#if live}
        {#each LAYERS as layer (layer.key)}
          <span class="legend"
            ><span class="key {layer.key}" aria-hidden="true"></span>{layer.name}{#if layer.kind}
              <span class="count" aria-label="{counts[layer.kind]} on the map"
                >{counts[layer.kind]}</span
              >{/if}</span
          >
        {/each}
      {/if}
      <span class="source"
        >The game's own map{#if across}, {across} km across{/if}, read from your installation.{#if map.missing.length > 0}
          {map.missing.length}
          {map.missing.length === 1 ? "tile" : "tiles"} could not be read.{/if}</span
      >
    </p>
  {/if}

  {#if load.kind === "error"}
    {#if noContent}
      <Row label="Open Server" chevron onclick={() => router.go("server")} />
    {/if}
    <Row label="Try Again" onclick={() => void records.loadMap()} />
  {/if}

  <div class="ps-section">Layers</div>
  {#if live}
    {#each LAYERS as layer (layer.key)}
      <SwitchRow label={layer.name} description={layer.hint} bind:checked={layers[layer.key]} />
    {/each}
    {#if markers.length === 0}
      <Notice>
        {playing
          ? "Cars show here once you drive out of the garage."
          : "Cars show here while you play on your server."}
      </Notice>
    {/if}
  {:else}
    <Notice>Coming in a future update: live positions of you, traffic and rivals.</Notice>
  {/if}
{/if}

<style>
  .map {
    position: relative;
    flex: none;
    display: flex;
    height: 360px;
    margin: 4px 18px 0;
    border-radius: var(--ps-radius);
    overflow: hidden;
    background: rgba(255, 255, 255, 0.04);
  }
  .map.empty {
    height: 220px;
  }
  .state {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 24px;
    text-align: center;
    color: var(--ps-text);
    font-size: 16px;
  }
  .state p {
    margin: 0;
  }
  .soft {
    color: var(--ps-soft);
    font-size: 14px;
  }
  .reason {
    max-width: 520px;
    overflow-wrap: anywhere;
  }
  .about {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 18px;
    margin: 10px 18px 4px;
    font-size: 13px;
    color: var(--ps-soft);
  }
  .source {
    color: var(--ps-dim);
  }
  .legend {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    color: var(--ps-text);
  }
  .count {
    color: var(--ps-soft);
    font-variant-numeric: tabular-nums;
  }
  /* Each layer's key matches its marker on the map. */
  .key {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--ink-soft);
  }
  .key.you {
    background: var(--crew);
  }
  .key.rivals {
    background: var(--speed);
  }
  .key.ring {
    background: transparent;
    border: 1.5px dashed var(--ink-soft);
  }
</style>
