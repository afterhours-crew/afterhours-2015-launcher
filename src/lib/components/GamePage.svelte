<script lang="ts">
  import type { Snippet } from "svelte";
  import { featureReady } from "$lib/state/capabilities";
  import { formatMoney } from "$lib/state/format";
  import { DOT_COLORS, type Game, type GameState } from "$lib/state/games";
  import type { LaunchBarModel, PlayAction } from "$lib/state/launchbar";
  import { current, records } from "$lib/state/records.svelte";
  import { navItems, type View } from "$lib/state/routes";
  import { session } from "$lib/state/session.svelte";
  import Upcoming from "./Upcoming.svelte";

  // A game's own page, in the console design language. The game's art runs
  // in a band across the top (Backdrop `band`); on it sit the game's name
  // and its numbers, and its tile rides over the band's lower edge. Under
  // the tile, a menu of everything that belongs to this game; the chosen
  // section opens beside it under a header with an underline. Escape goes
  // back to the games and P plays, as the key hints say (App.svelte).
  let {
    game,
    icon,
    view,
    model,
    onPlay,
    onNavigate,
    children,
  }: {
    game: Game & { state: GameState };
    icon: string | null;
    view: View;
    model: LaunchBarModel;
    onPlay: (action: PlayAction) => void;
    onNavigate: (view: View) => void;
    children: Snippet;
  } = $props();

  let items = $derived(navItems((feature) => featureReady(session.info?.server, feature)));
  let section = $derived(items.find((item) => item.id === view) ?? items[0]!);
  let profile = $derived(current(records.profile));
  let serverState = $derived(model.stateLine.split(" · ")[0] ?? model.stateLine);

  function typing(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
  }

  function keydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (typing(event.target)) return;
    if (event.key === "Escape") onNavigate("home");
    else if (event.key.toLowerCase() === "p" && model.play.action && !model.play.disabled) {
      onPlay(model.play.action);
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="page" style="--tint: {game.tint}">
  <div class="band">
    <div class="cover" class:has-icon={icon !== null} aria-hidden="true">
      {#if icon}<img src={icon} alt="" />{:else}<span class="short">{game.short}</span>{/if}
    </div>
    <div class="name ah-on-art">
      <h1>{game.name}</h1>
      <p>{game.place}</p>
    </div>
    <dl class="numbers ah-on-art">
      <div>
        <dt>Server</dt>
        <dd>
          {#if model.dot}<span
              class="dot"
              style="background: {DOT_COLORS[model.dot]}"
              aria-hidden="true"
            ></span>{/if}{serverState}
        </dd>
      </div>
      <div>
        <dt>REP level</dt>
        <dd>{profile?.reputation?.level ?? "–"}</dd>
      </div>
      <div>
        <dt>Bank</dt>
        <dd>{profile?.bank ? formatMoney(profile.bank.balance) : "–"}</dd>
      </div>
    </dl>
  </div>

  <div class="lower">
    <nav aria-label="{game.name} sections">
      {#each items as item (item.id)}
        <button
          type="button"
          class="item"
          aria-current={view === item.id ? "page" : undefined}
          onclick={() => onNavigate(item.id)}
        >
          <span>{item.label}</span>
          {#if item.upcoming}<Upcoming compact />{/if}
        </button>
      {/each}
    </nav>
    <section class="content" aria-labelledby="section-title">
      <div class="heading">
        <h2 id="section-title">{section.label}</h2>
        <span class="rule" aria-hidden="true"><span></span></span>
      </div>
      <div class="slot">
        {@render children()}
      </div>
    </section>
  </div>
</div>

<style>
  /* Measured from the console design's game page (reference image 4) at
     1280 × 720: band to y 246, tile 167 px at (67, 135), name caps from y 161
     at x 294, numbers from x 828, menu ring 167 × 41 at y 333 with items
     every 46 px, section header at x 355 with its underline at y 298. */
  .page {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .band {
    position: relative;
    flex: 0 0 204px;
  }
  .cover {
    position: absolute;
    left: 67px;
    top: 82px;
    z-index: 1;
    width: 167px;
    height: 167px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    background: linear-gradient(150deg, rgba(var(--tint), 0.7), rgba(16, 16, 22, 0.95));
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.5);
  }
  .cover.has-icon {
    overflow: hidden;
    background: #000;
  }
  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .short {
    font-weight: 800;
    font-size: 36px;
    letter-spacing: 0.04em;
  }
  .name {
    position: absolute;
    left: 294px;
    top: 101px;
    right: 480px;
  }
  h1 {
    margin: 0;
    font-size: 35px;
    line-height: 1.1;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name p {
    margin: 9px 0 0;
    font-size: 14px;
  }
  .numbers {
    position: absolute;
    left: 828px;
    top: 104px;
    margin: 0;
    display: flex;
    gap: 62px;
  }
  dt {
    font-size: 12px;
    white-space: nowrap;
  }
  dd {
    margin: 3px 0 0;
    line-height: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 24px;
    font-weight: 400;
    white-space: nowrap;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .lower {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: 167px minmax(0, 1fr);
    column-gap: 119px;
    padding: 0 68px 0 67px;
  }
  nav {
    padding-top: 76px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    overflow: auto;
  }
  .item {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    height: 41px;
    padding: 0 14px 0 14px;
    border-radius: 6px;
    border: 2px solid transparent;
    color: var(--ink);
    font-size: 16px;
    text-align: left;
  }
  .item:hover {
    background: var(--hover);
  }
  .item[aria-current="page"] {
    border-color: var(--ring);
  }
  .item span {
    white-space: nowrap;
  }
  .item[aria-current="page"]::after {
    content: "";
    flex: 0 1 40px;
    min-width: 12px;
    height: 2px;
    border-radius: 1px;
    background: rgba(255, 255, 255, 0.35);
  }
  .content {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding-top: 16px;
  }
  .heading {
    width: 380px;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 400;
  }
  .rule {
    display: block;
    height: 2px;
    background: rgba(255, 255, 255, 0.25);
  }
  .rule span {
    display: block;
    width: 48px;
    height: 100%;
    background: var(--ring);
  }
  .slot {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    margin-top: 12px;
  }
  /* The console design puts a section's content flat on the slate, lined up
     with its header: the sections' own panels lose their boxes and their
     outer margins here. */
  .slot :global(.scene > main) {
    padding-left: 0;
    padding-right: 0;
    padding-top: 18px;
  }
  /* The header above already names the section. */
  .slot :global(.scene > main .t-view-title) {
    display: none;
  }
  .slot :global(.ah-glass) {
    background: transparent;
    border: 0;
    box-shadow: none;
    padding-left: 0;
    padding-right: 0;
  }
</style>
