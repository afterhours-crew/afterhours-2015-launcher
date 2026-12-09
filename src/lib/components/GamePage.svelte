<script lang="ts">
  import type { Snippet } from "svelte";
  import { featureReady } from "$lib/state/capabilities";
  import { type Game, type GameState } from "$lib/state/games";
  import type { LaunchBarModel, PlayAction } from "$lib/state/launchbar";
  import { navItems, type View } from "$lib/state/routes";
  import { session } from "$lib/state/session.svelte";
  import SideMenu from "$lib/console/SideMenu.svelte";
  import { navScope } from "$lib/console/focus";

  // A game's own page. The game's art fills the window behind a dark glass;
  // on the left the game's tile, its name and a menu of everything that
  // belongs to it; beside them the chosen section, from the top of the page
  // to the bottom, scrolling. (Its numbers are on the home's tile.) Escape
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
    <div class="name">
      <h1>{game.name}</h1>
      <p>{game.place}</p>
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
  <!-- The open section, from the top of the page to the bottom. The menu
       beside it says which one it is. -->
  <section
    class="content ps-compact"
    aria-label="{section.label} · {game.name}"
    data-nav-group
    data-nav-first
  >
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
    /* One row, exactly the page's height: the section scrolls inside it
       instead of growing past the window. */
    grid-template-rows: minmax(0, 1fr);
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
  .name {
    min-width: 0;
    margin-top: -12px;
  }
  h1 {
    margin: 0;
    font-size: 17px;
    line-height: 1.25;
    font-weight: 500;
  }
  .name p {
    margin: 3px 0 0;
    font-size: 12px;
    color: var(--ps-soft);
  }
  .slot {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  /* A section that does not scroll by itself scrolls here, top to bottom. */
  .slot :global(.scene) {
    overflow: auto;
    padding-bottom: 24px;
  }
</style>
