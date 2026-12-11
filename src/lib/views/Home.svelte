<script lang="ts">
  import { untrack } from "svelte";
  import GameHub from "$lib/components/GameHub.svelte";
  import GameRail from "$lib/components/GameRail.svelte";
  import { navScope } from "$lib/console/focus";
  import { lastSession } from "$lib/state/garage";
  import { EMPTY_HERO, type Game, type GameState, type RailEnd } from "$lib/state/games";
  import type { LaunchBarModel, PlayAction } from "$lib/state/launchbar";
  import { library } from "$lib/state/library.svelte";
  import { current, records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { SECTION_LABELS, SECTIONS } from "$lib/state/routes";
  import { session } from "$lib/state/session.svelte";

  // The console home: the row of game tiles, with Add and Settings at its
  // end, then the selected tile's name: for a game, three of its numbers
  // (server, REP level, last session). Cross, or Down, on a game opens its
  // hub (GameHub.svelte): the row shrinks to the top, with Play and the
  // game's details below; on Add or Settings it opens that page. Options
  // (O, the Menu button) opens the game's page. In the hub, highlighting
  // another game in the small row shows that game's hub; highlighting Add
  // or Settings closes the hub. The row is one and the same
  // in both: it shrinks into the hub and grows back, never drawn anew. Its
  // buttons are the key
  // hints along the bottom (App.svelte). The game's art, or the launcher's
  // own animation, fills the window behind it.
  let {
    games,
    ends,
    model,
    onOpen,
    onPlay,
  }: {
    games: (Game & { state: GameState })[];
    /** The tiles after the games (games.ts: railEnds). */
    ends: RailEnd[];
    model: LaunchBarModel;
    /** Cross on a tile (App.svelte: the hub, Add or Settings). */
    onOpen: (index: number) => void;
    onPlay: (action: PlayAction) => void;
  } = $props();

  let index = $derived(Math.min(library.picked, games.length + ends.length - 1));
  let rail: { step: (key: string) => boolean; current: () => HTMLElement | undefined } | undefined =
    $state();
  let game = $derived(games[index] ?? null);
  let end = $derived(game ? null : (ends[index - games.length] ?? null));
  // The hub is a game's: on Add or Settings the row stays large.
  let hub = $derived(library.hub && game !== null);
  const SETTINGS_LINE = `The launcher's own settings: ${SECTIONS.settings
    .map((s) => SECTION_LABELS[s].toLowerCase())
    .join(", ")}.`;

  let profile = $derived(current(records.profile));
  let sessions = $derived(current(records.sessions)?.sessions ?? null);
  let last = $derived(lastSession(session.status, sessions, new Date()));
  $effect(() => {
    if (records.canSessions && games.length > 0) untrack(() => void records.loadSessions());
  });

  let serverState = $derived(model.stateLine.split(" · ")[0] ?? model.stateLine);

  // While the hub is open the page is one highlight scope: the small row
  // and the hub's buttons. Circle closes it, and the highlight goes back to
  // the row's selected tile, which may be another game by then.
  function hubScope(node: HTMLElement, open: boolean) {
    let scope: ReturnType<typeof navScope> | null = null;
    const set = (on: boolean) => {
      if (on && !scope) {
        scope = navScope(node, {
          onBack: () => (library.hub = false),
          returnTo: () => rail?.current(),
        });
      } else if (!on && scope) {
        scope.destroy();
        scope = null;
        node.removeAttribute("data-nav-scope");
      }
    };
    set(open);
    return { update: set, destroy: () => set(false) };
  }

  // O opens the selected game's page (its options), as the key hint says.
  function keydown(event: KeyboardEvent) {
    const el = event.target as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)))
      return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "o" && game) {
      router.go("garage");
      return;
    }
    if (hub) return;
    // Nothing highlighted yet (the window just opened): Enter still acts on
    // the selected tile, as the hint says.
    const onItem = el instanceof Element ? el.closest("button, a, [data-nav]") : null;
    if (event.key === "Enter" && !onItem && !event.defaultPrevented) {
      event.preventDefault();
      onOpen(index);
    }
    // The arrows move along the row and Down opens the tile, from anywhere.
    if (!onItem && !event.defaultPrevented) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        onOpen(index);
      } else if (rail?.step(event.key)) {
        event.preventDefault();
      }
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<main class:hub use:hubScope={hub}>
  <GameRail
    bind:this={rail}
    {games}
    {ends}
    icons={library.icons}
    selected={index}
    compact={hub}
    onSelect={(i) => {
      library.picked = i;
      // Add and Settings have no hub: highlighting one in the small row
      // closes the hub and the row grows back to its full size.
      if (i >= games.length) library.hub = false;
    }}
    {onOpen}
  />

  {#if hub && game}
    <GameHub {game} {model} {onPlay} />
  {:else}
    <section
      class="info ah-on-art"
      aria-label={game?.name ?? (end === "settings" ? "Settings" : "Add a game")}
    >
      {#if game}
        <h1>{game.name}</h1>
        <dl class="stats">
          <div class="stat">
            <dt>Server</dt>
            <dd>{serverState}</dd>
          </div>
          <div class="stat">
            <dt>REP level</dt>
            <dd>{profile?.reputation?.level ?? "–"}</dd>
          </div>
          <div class="stat">
            <dt>{last?.title ?? "Last session"}</dt>
            <dd>{last?.state ?? "None yet"}</dd>
          </div>
        </dl>
      {:else if end === "settings"}
        <h1>Settings</h1>
        <p class="body">{SETTINGS_LINE}</p>
      {:else}
        <h1>{games.length === 0 ? EMPTY_HERO.title : "Add a game"}</h1>
        <p class="body">{EMPTY_HERO.body}</p>
      {/if}
    </section>
  {/if}
</main>

<style>
  /* Under the top row: the tiles' row from y 140 at 1280 × 720. In a
     taller window the whole block moves down by --centre (App.svelte). The
     hub's small row sits right under the top row. */
  main {
    position: relative;
    isolation: isolate;
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    padding-top: calc(72px + var(--centre, 0px));
    /* The row's own length and easing (GameRail.svelte). */
    transition: padding-top 360ms var(--ps-ease);
    animation: ps-fade 320ms var(--ps-ease) both;
  }
  main.hub {
    padding-top: 6px;
  }
  /* The hub's darkening is the window backdrop's (Backdrop.svelte,
     `hub`), so it reaches under the key hints to the bottom edge. */
  /* Measured from the concept at 1280 × 720: title caps from y 440, labels
     from 498, values 517 to 538; columns 68 px apart. */
  .info {
    padding: 26px 68px 0;
    animation: ps-fade 320ms var(--ps-ease) 80ms both;
  }
  @media (prefers-reduced-motion: reduce) {
    main,
    .info {
      transition: none;
      animation: none;
    }
  }
  h1 {
    margin: 0;
    font-size: 36px;
    line-height: 1.1;
    font-weight: 500;
    letter-spacing: -0.005em;
  }
  .stats {
    margin: 22px 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: 14px 68px;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  dt {
    font-size: 11px;
    line-height: 16px;
    color: var(--ink);
  }
  dd {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 29px;
    line-height: 1.1;
    font-weight: 400;
  }
  .body {
    margin: 22px 0 0;
    max-width: 560px;
    font-size: 17px;
    line-height: 1.5;
  }
</style>
