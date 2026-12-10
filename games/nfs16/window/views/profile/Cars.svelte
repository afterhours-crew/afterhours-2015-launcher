<script lang="ts">
  import type { Profile } from "../../api/types";
  import CarImage from "../../components/CarImage.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Select from "$lib/console/Select.svelte";
  import TextField from "$lib/console/TextField.svelte";
  import { featureReady } from "../../state/capabilities";
  import { carPicture } from "../../state/carimages";
  import {
    carName,
    filterCars,
    filterOptions,
    groupCars,
    sortCars,
    summaryLine,
    whereLabel,
    whereLong,
    type CarFilter,
    type CarGroup,
    type CarSort,
  } from "../../state/cars";
  import { formatCount, formatMoney } from "$lib/state/format";
  import { viaApi } from "../../state/server";
  import { session } from "../../state/session.svelte";

  // Driver › Cars (H2): every owned car, garage and warehouse, from the
  // profile's `cars`. Identical warehouse cars share a row ("× 4"). Names
  // are the game's localized ones, else the blueprint label. Wraps and
  // tuning are not reported, so they are not shown. The highlighted (or
  // picked) car's details sit beside the list.
  let { profile }: { profile: Profile } = $props();

  let filter = $state<CarFilter>("all");
  let sort = $state<CarSort>("slot");
  let query = $state("");
  let selectedKey = $state<string | null>(null);

  let cars = $derived(profile.cars ?? []);
  // Pictures need the server's `car-images`; without it the column is not shown.
  let pictures = $derived(featureReady(session.info?.server, "car-images"));
  let rows = $derived(groupCars(sortCars(filterCars(cars, filter, query), sort)));
  let all = $derived(groupCars(sortCars(cars, "slot")));
  let selected = $derived<CarGroup | null>(
    rows.find((g) => g.key === selectedKey) ??
      all.find((g) => g.key === selectedKey) ??
      rows[0] ??
      all[0] ??
      null,
  );

  const sorts: { value: CarSort; label: string }[] = [
    { value: "slot", label: "Where" },
    { value: "name", label: "Car" },
    { value: "value", label: "Sells For" },
  ];
</script>

{#if profile.car_summary}
  <div class="ps-section">{summaryLine(profile.car_summary, cars.length)}</div>
{/if}

{#if profile.cars === null}
  <Notice>Cars show once the game's content has been prepared: start a session once.</Notice>
{:else}
  <!-- Show, Sort By and Search share one band, so the list starts on the
       first screen. -->
  <div class="filters">
    <Select
      label="Show"
      description="All your cars, only those in the garage, or only those in the warehouse."
      options={filterOptions(cars)}
      value={filter}
      onchange={(next) => (filter = next)}
    />
    <Select
      label="Sort By"
      description="Where sorts by garage slot, then the warehouse."
      options={sorts}
      value={sort}
      onchange={(next) => (sort = next)}
    />
    <TextField label="Search" bind:value={query} placeholder="All cars" />
  </div>

  <div class="split">
    <div class="list" class:pictures role="group" aria-label="Car list" data-nav-group>
      <div class="grid header" aria-hidden="true">
        {#if pictures}<span></span>{/if}
        <span>Car</span>
        <span>Where</span>
        <span class="right">Parts</span>
        <span class="right">Sells For</span>
      </div>
      {#each rows as row (row.key)}
        <button
          type="button"
          class="car grid ps-hl"
          data-nav
          aria-pressed={selected?.key === row.key}
          onfocus={() => (selectedKey = row.key)}
          onclick={() => (selectedKey = row.key)}
        >
          {#if pictures}
            <!-- Identical cars share a row, so they share its picture. -->
            <CarImage
              picture={carPicture(
                row.car.image,
                "medium",
                pictures,
                profile.car_images,
                viaApi(session.settings),
              )}
              alt={carName(row.car)}
              ratio="64 / 36"
              width="64px"
              icon={18}
              radius="4px"
            />
          {/if}
          <span class="name"
            >{carName(row.car)}{#if row.count > 1}<span class="soft">
                × {row.count}</span
              >{/if}</span
          >
          <span
            class="where"
            class:active={row.car.location === "active"}
            class:stored={row.car.location === "warehouse"}>{whereLabel(row.car)}</span
          >
          <span class="num">{formatCount(row.car.installed_parts)}</span>
          <span class="num">{formatMoney(row.car.sale_price)}</span>
        </button>
      {:else}
        <Notice
          >{cars.length === 0 ? "No cars in this save yet." : "No cars match that search."}</Notice
        >
      {/each}
    </div>

    {#if selected}
      {@const car = selected.car}
      <!-- A column of its own: up from its top goes to what is above it
           (Search), not into the car list beside it. -->
      <aside aria-label="Selected car" data-nav-group>
        {#if pictures}
          <CarImage
            picture={carPicture(
              car.image,
              "large",
              pictures,
              profile.car_images,
              viaApi(session.settings),
            )}
            alt={carName(car)}
            ratio="16 / 9"
            icon={32}
          />
        {/if}
        <span class="title">
          <span class="soft"
            >{whereLong(car)}{#if selected.count > 1}
              · {selected.count} alike{/if}</span
          >
          <span class="car-title">{carName(car)}</span>
        </span>
        <div class="facts">
          <InfoRow label="Parts Installed" value={formatCount(car.installed_parts)} />
          <InfoRow label="Spare Parts" value={formatCount(car.spare_parts)} />
          <InfoRow label="Sells For" value={formatMoney(car.sale_price)} />
          <InfoRow label="Item ID" value={car.id} mono />
          {#if car.vehicle}<InfoRow
              label="Blueprint"
              value={car.vehicle.asset_name}
              mono
              stack
            />{/if}
        </div>
        <p class="note">
          The item ID is the car's item in your save. Store, collect and swap cars in the game's
          garage.
        </p>
      </aside>
    {/if}
  </div>
{/if}

<style>
  .filters {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0 10px;
    align-items: start;
  }
  .split {
    display: flex;
    align-items: flex-start;
    gap: 20px;
    margin-top: 14px;
  }
  .list {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  aside {
    position: sticky;
    top: 0;
    flex: 0 0 260px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 78px 44px 84px;
    gap: 10px;
    align-items: center;
    padding: 0 14px;
  }
  .pictures .grid {
    grid-template-columns: 64px minmax(0, 1fr) 78px 44px 84px;
  }
  .header {
    padding-bottom: 6px;
    font-size: 13px;
    color: var(--ps-dim);
  }
  .car {
    min-height: 52px;
    padding-top: 6px;
    padding-bottom: 6px;
    border-radius: var(--ps-radius);
    color: var(--ps-text);
    text-align: left;
    font-size: 16px;
    background: transparent;
  }
  .car::after {
    content: "";
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: -1px;
    height: 1px;
    background: var(--ps-line);
  }
  .car:focus::after {
    opacity: 0;
  }
  .car[aria-pressed="true"]:not(:focus) {
    background-color: rgba(255, 255, 255, 0.04);
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .soft {
    color: var(--ps-soft);
    font-size: 14px;
  }
  .where {
    font-size: 15px;
  }
  .where.active {
    color: var(--crew);
  }
  .where.stored {
    color: var(--ps-soft);
  }
  .right,
  .num {
    text-align: right;
  }
  .num {
    font-size: 15px;
    color: var(--ps-soft);
    font-variant-numeric: tabular-nums;
  }
  .title {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .car-title {
    font-size: 20px;
    line-height: 1.25;
  }
  .facts {
    margin: 0 -16px;
  }
  .facts :global(.info) {
    min-height: 0;
    padding: 9px 16px;
  }
  .note {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--ps-soft);
  }
</style>
