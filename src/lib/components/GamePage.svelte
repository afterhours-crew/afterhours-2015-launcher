<script lang="ts">
  import type { Snippet } from "svelte";
  import { featureReady } from "$lib/state/capabilities";
  import { formatMoney } from "$lib/state/format";
  import { type Game, type GameState } from "$lib/state/games";
  import type { LaunchBarModel, PlayAction } from "$lib/state/launchbar";
  import { current, records } from "$lib/state/records.svelte";
  import { navItems, type View } from "$lib/state/routes";
  import { session } from "$lib/state/session.svelte";
  import SideMenu from "$lib/console/SideMenu.svelte";
  import { navScope } from "$lib/console/focus";

  // A game's own page. The game's art fills the window behind a dark glass;
  // on the left the game's tile and a menu of everything that belongs to it,
  // beside them the game's name and numbers, then the chosen section under
  // a header with an underline, filling the height and scrolling. Escape
  // goes back to the games and P plays, as the key hints say (App.svelte).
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
    // Circle (Escape) goes back through the focus engine's scope.
    if (event.key.toLowerCase() === "p" && model.play.action && !model.play.disabled) {
      onPlay(model.play.action);
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<div class="page" style="--tint: {game.tint}" use:navScope={{ onBack: () => onNavigate("home") }}>
  <div class="side">
    <div class="cover" class:has-icon={icon !== null} aria-hidden="true">
      {#if icon}<img src={icon} alt="" />{:else}<span class="short">{game.short}</span>{/if}
    </div>
    <div class="menu">
      <SideMenu
        items={items.map((i) => ({ id: i.id, label: i.label, upcoming: i.upcoming }))}
        value={view}
        label="{game.name} sections"
        look="ring"
        onselect={(id) => onNavigate(id)}
      />
    </div>
  </div>
  <section class="content ps-compact" aria-labelledby="section-title" data-nav-group data-nav-first>
    <header>
      <div class="name">
        <h1>{game.name}</h1>
        <p>{game.place}</p>
      </div>
      <dl class="numbers">
        <div>
          <dt>Server</dt>
          <dd>{serverState}</dd>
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
    </header>
    <div class="heading">
      <h2 id="section-title">{section.label}</h2>
      <span class="rule" aria-hidden="true"><span></span></span>
    </div>
    <div class="slot">
      {@render children()}
    </div>
  </section>
</div>

<style>
  /* The cover and its menu keep the console design's game page (reference
     image 4): tile 167 px at x 67, menu ring 167 × 41, items every 46 px.
     The section beside them runs the full height of the window. */
  .page {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: 167px minmax(0, 1fr);
    column-gap: 72px;
    padding: 8px 56px 0 67px;
  }
  .side {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 26px;
  }
  .cover {
    flex: 0 0 auto;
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
  .menu {
    min-height: 0;
    overflow: auto;
    padding: 2px 0 16px;
  }
  .content {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  header {
    flex: 0 0 auto;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 32px;
    padding: 0 14px 14px;
  }
  .name {
    min-width: 0;
  }
  h1 {
    margin: 0;
    font-size: 26px;
    line-height: 1.15;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .name p {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--ps-soft);
  }
  .numbers {
    flex: 0 0 auto;
    margin: 0;
    display: flex;
    gap: 36px;
  }
  dt {
    font-size: 11px;
    color: var(--ps-soft);
    white-space: nowrap;
  }
  dd {
    margin: 3px 0 0;
    line-height: 1;
    font-size: 18px;
    white-space: nowrap;
  }
  .heading {
    flex: 0 0 auto;
    width: 320px;
    max-width: 100%;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 0 14px;
  }
  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 400;
  }
  .rule {
    display: block;
    height: 2px;
    background: rgba(255, 255, 255, 0.18);
  }
  .rule span {
    display: block;
    width: 40px;
    height: 100%;
    background: var(--ring);
  }
  .slot {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    margin-top: 6px;
  }
  /* A section that does not scroll by itself scrolls here, top to bottom. */
  .slot :global(.scene) {
    overflow: auto;
    padding-bottom: 24px;
  }
</style>
