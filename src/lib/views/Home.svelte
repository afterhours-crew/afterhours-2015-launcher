<script lang="ts">
  import { untrack } from "svelte";
  import GameRail from "$lib/components/GameRail.svelte";
  import { lastSession } from "$lib/state/garage";
  import { EMPTY_HERO, type Game, type GameState } from "$lib/state/games";
  import type { LaunchBarModel } from "$lib/state/launchbar";
  import { library } from "$lib/state/library.svelte";
  import { current, records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { session } from "$lib/state/session.svelte";

  // The console home: the row of game tiles, then the selected game's name
  // and three of its numbers (server, REP level, last session). Its buttons are the key hints along the bottom
  // (App.svelte). The game's art, or the launcher's own animation, fills
  // the window behind it.
  let {
    games,
    model,
    onEnter,
  }: {
    games: (Game & { state: GameState })[];
    model: LaunchBarModel;
    /** Enter on the selected tile (App.svelte: Play, or Add). */
    onEnter: (index: number) => void;
  } = $props();

  let index = $derived(Math.min(library.picked, games.length));
  let game = $derived(games[index] ?? null);

  let profile = $derived(current(records.profile));
  let sessions = $derived(current(records.sessions)?.sessions ?? null);
  let last = $derived(lastSession(session.status, sessions, new Date()));
  $effect(() => {
    if (records.canSessions && games.length > 0) untrack(() => void records.loadSessions());
  });

  let serverState = $derived(model.stateLine.split(" · ")[0] ?? model.stateLine);

  function open(i: number) {
    library.picked = i;
    router.go(i < games.length ? "garage" : "add");
  }

  // O opens the selected game's page (its options), as the key hint says.
  function keydown(event: KeyboardEvent) {
    const el = event.target as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)))
      return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "o" && game) open(index);
  }
</script>

<svelte:window onkeydown={keydown} />

<main>
  <GameRail
    {games}
    icons={library.icons}
    selected={index}
    onSelect={(i) => (library.picked = i)}
    onOpen={open}
    {onEnter}
  />

  <section class="info ah-on-art" aria-label={game?.name ?? "Add a game"}>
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
    {:else}
      <h1>{games.length === 0 ? EMPTY_HERO.title : "Add a game"}</h1>
      <p class="body">{EMPTY_HERO.body}</p>
    {/if}
  </section>
</main>

<style>
  /* The tile row, the name and the numbers form one group, centred on the
     screen as in the reference images (at 1280 × 720: row from y 192, numbers
     to y 543). The bottom offset accounts for the tab row above being taller
     than the key hints below, so the group centres on the whole window. */
  main {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding-bottom: 78px;
  }
  /* Measured from the concept at 1280 × 720: title caps from y 440, labels
     from 498, values 517 to 538; columns 68 px apart. */
  .info {
    padding: 26px 68px 0;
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
