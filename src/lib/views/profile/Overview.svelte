<script lang="ts">
  import IconArchive from "@tabler/icons-svelte/icons/archive";
  import IconFlag3 from "@tabler/icons-svelte/icons/flag-3";
  import IconMap2 from "@tabler/icons-svelte/icons/map-2";
  import IconUserEdit from "@tabler/icons-svelte/icons/user-edit";
  import type { Profile } from "$lib/api/types";
  import Avatar from "$lib/components/Avatar.svelte";
  import CarImage from "$lib/components/CarImage.svelte";
  import CountUp from "$lib/components/CountUp.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { featureReady } from "$lib/state/capabilities";
  import { carPicture } from "$lib/state/carimages";
  import { carName, garageList } from "$lib/state/cars";
  import { formatCount, formatMoney } from "$lib/state/format";
  import {
    collectionRows,
    driverCard,
    recordedStats,
    repCategories,
    repProgress,
    speedList,
    tableTiles,
  } from "$lib/state/profile";
  import { current, records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { viaApi } from "$lib/state/server";
  import { session } from "$lib/state/session.svelte";
  import { storySummary } from "$lib/state/story";
  import { followStory } from "$lib/state/story-follow.svelte";

  // Driver › Overview (G1b): who the driver is, the story in two lines,
  // REP by category, the driving stats, the cars and the collection. Stats
  // are the raw stored integers: the game's units for distance, time and
  // speed are not confirmed, and the note under them says so.
  let { profile }: { profile: Profile } = $props();

  let now = $derived(new Date());
  let card = $derived(driverCard(profile, now));
  let progress = $derived(repProgress(profile.reputation));
  let categories = $derived(repCategories(profile.reputation, profile.tables));
  let stats = $derived(
    recordedStats(tableTiles(profile.tables?.["GameplayStatsTable"], profile.cars)),
  );
  let speed = $derived(speedList(profile.tables));
  let started = $derived(
    speed ? (profile.tables?.["SpeedListStatsTable"]?.["Started"]?.value ?? 0) : 0,
  );
  let showSpeed = $state(false);
  let cars = $derived(profile.cars ? garageList(profile.cars) : null);
  let held = $derived(collectionRows(profile.counts));
  let pictures = $derived(featureReady(session.info?.server, "car-images"));
  let active = $derived(profile.cars?.find((c) => c.location === "active") ?? null);

  // The story in two lines: the prologue and the main story (canvas K6).
  followStory();
  let story = $derived(current(records.story));
  let summary = $derived(story ? storySummary(story) : null);
  let prologue = $derived.by(() => {
    if (!summary) return null;
    if (!summary.complete)
      return summary.started
        ? `${summary.done} of ${summary.total} done · next: ${summary.next}`
        : "Not started";
    if (summary.how === "set") return "Complete · set in launcher";
    if (summary.how === "kept") return "Complete · from an older save";
    return "Complete · played";
  });
</script>

<div class="ps-section">Driver</div>
<div class="who">
  <Avatar name={card.name} color={session.settings.avatar} size={56} />
  <span class="names">
    <span class="name">{card.name}</span>
    {#if card.subline}<span class="subline">{card.subline}</span>{/if}
  </span>
</div>
<InfoRow label="REP Level">
  {#if profile.reputation?.level != null}<CountUp
      value={profile.reputation.level}
      format={String}
    />{:else}{card.level}{/if}
</InfoRow>
<InfoRow label="Bank">
  {#if profile.bank}<CountUp
      value={profile.bank.balance}
      format={formatMoney}
    />{:else}{card.bank}{/if}
</InfoRow>
{#if progress}
  <div class="progress">
    <div class="progress-text">
      <span>{progress.title}</span>
      <span class="soft">{progress.detail}</span>
    </div>
    <div
      class="bar"
      role="progressbar"
      aria-label={progress.nextLevel ? `Progress to REP level ${progress.nextLevel}` : "REP level"}
      aria-valuemin="0"
      aria-valuemax={progress.span}
      aria-valuenow={progress.into}
    >
      <div class="fill" style="width: {Math.round(progress.fraction * 100)}%"></div>
    </div>
  </div>
{/if}
<Row
  label="Edit Driver"
  description="Pick your picture's colour. Name, bank and REP show here too."
  chevron
  onclick={() => router.go("profile", "edit-driver")}
>
  {#snippet icon()}<IconUserEdit size={22} stroke={1.6} />{/snippet}
</Row>

{#if summary}
  <div class="ps-section">Story</div>
  <Row
    label="Prologue"
    description="Opens the Story page."
    value={prologue}
    chevron
    onclick={() => router.go("profile", "story")}
  >
    {#snippet icon()}{#if summary?.how === "kept"}<IconArchive
          size={22}
          stroke={1.6}
        />{:else}<IconFlag3 size={22} stroke={1.6} />{/if}{/snippet}
  </Row>
  <InfoRow
    label="Main Story"
    value={summary.complete
      ? "Open in the game · coming in a future update"
      : "Opens after the prologue"}
  />
{/if}

{#if categories}
  <div class="ps-section">REP by category</div>
  <div class="block">
    <div class="categories">
      {#each categories as row (row.key)}
        <span class="tag" style="background: {row.color}">{row.label}</span>
        <div class="track" aria-hidden="true">
          <div style="width: {Math.round(row.fraction * 100)}%; background: {row.color}"></div>
        </div>
        <span class="score" class:zero={row.fraction === 0}>{row.score}</span>
      {/each}
    </div>
    <p class="note">
      Each event type earns its own REP. Medals come from the prestige table in your save; what each
      value means is not decoded yet.
    </p>
  </div>
{/if}

<div class="ps-section">Driving stats</div>
{#if stats.length === 0}
  <Notice>No driving stats yet. They fill in as your server records your driving.</Notice>
{:else}
  {#each stats as tile (tile.column)}
    <InfoRow label={tile.name ? "Favorite Car" : tile.label}>
      {#if tile.name}{tile.name}{:else if tile.raw !== null}<CountUp
          value={tile.raw}
          format={formatCount}
        />{:else}{tile.value}{/if}
    </InfoRow>
  {/each}
  <Notice
    >Raw values from your save. The game's units for distance, time and speed are not confirmed, so
    none are shown.</Notice
  >
{/if}
{#if speed}
  <Row
    label="SpeedList"
    description={showSpeed ? "Hides your finishing positions." : "Shows your finishing positions."}
    value={started > 0 ? speed.summary : "no races yet"}
    chevron
    onclick={() => (showSpeed = !showSpeed)}
  >
    {#snippet icon()}<IconFlag3 size={22} stroke={1.6} />{/snippet}
  </Row>
  {#if showSpeed}
    <div
      class="block histogram"
      role="img"
      aria-label="Finishing positions: {speed.positions
        .map((p) => `${p.label} ${p.count}`)
        .join(', ')}"
    >
      {#each speed.positions as p (p.label)}
        <div class="column">
          <span>{p.count}</span>
          <div
            class="bar-v"
            style="height: {Math.max(2, Math.round(p.fraction * 80))}px; opacity: {p.count
              ? 0.4 + 0.6 * p.fraction
              : 0.25}"
          ></div>
          <span>{p.label}</span>
        </div>
      {/each}
    </div>
  {/if}
{/if}

<div class="ps-section">
  Cars{#if profile.cars}
    · {formatCount(profile.cars.length)}{/if}
</div>
{#if cars}
  {#if pictures && active}
    <div class="picture">
      <CarImage
        picture={carPicture(
          active.image,
          "large",
          pictures,
          profile.car_images,
          viaApi(session.settings),
        )}
        alt={carName(active)}
        ratio="16 / 9"
        icon={32}
      />
    </div>
  {/if}
  {#each cars.garage as car (car.slot)}
    <InfoRow label={car.name} value={car.active ? "Active" : "Garage"} />
  {/each}
  {#if cars.warehouse}<InfoRow label="Warehouse" value={cars.warehouse} />{/if}
  <Row
    label="All Cars"
    description="Every car you own, in the garage and the warehouse."
    chevron
    onclick={() => router.go("profile", "cars")}
  />
{:else}
  <Notice>Cars show once the game's content has been prepared.</Notice>
{/if}

<div class="ps-section">Collection</div>
{#each held.rows as row (row.label)}
  <InfoRow label={row.label} value={row.value} />
{/each}
{#if held.none}<Notice>{held.none}</Notice>{/if}

<style>
  .who {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 6px 18px 10px;
  }
  .names {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .name {
    font-size: 22px;
    overflow-wrap: anywhere;
  }
  .subline,
  .soft {
    font-size: 14px;
    color: var(--ps-soft);
  }
  .progress {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--ps-line);
  }
  .progress-text {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 12px;
    font-size: 17px;
  }
  .bar,
  .track {
    height: 6px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.12);
    overflow: hidden;
  }
  .fill {
    min-width: 6px;
    height: 100%;
    border-radius: 3px;
    background: var(--ps-text);
  }
  .track > div {
    height: 100%;
  }
  .block {
    margin: 8px 18px;
    padding: 14px 16px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    color: var(--ps-soft);
  }
  .categories {
    display: grid;
    grid-template-columns: 92px minmax(0, 1fr) 80px;
    gap: 12px 16px;
    align-items: center;
  }
  .tag {
    justify-self: start;
    padding: 2px 10px;
    border-radius: 999px;
    color: var(--on-ink);
    font-size: 13px;
    font-weight: 600;
  }
  .score {
    text-align: right;
    font-size: 15px;
    color: var(--ps-text);
    font-variant-numeric: tabular-nums;
  }
  .zero {
    color: var(--ps-dim);
  }
  .note {
    margin: 14px 0 0;
    font-size: 14px;
    line-height: 1.5;
  }
  .histogram {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 10px;
    align-items: end;
    font-size: 13px;
  }
  .column {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .bar-v {
    width: 100%;
    max-width: 36px;
    border-radius: 4px 4px 0 0;
    background: var(--speed);
  }
  .picture {
    width: 360px;
    max-width: calc(100% - 36px);
    margin: 4px 18px 8px;
  }
</style>
