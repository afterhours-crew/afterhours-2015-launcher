<script lang="ts">
  import { staggerIn } from "$lib/motion";
  import EmptyLine from "$lib/components/EmptyLine.svelte";
  import { consoleState } from "$lib/state/console.svelte";
  import {
    DOT_COLORS,
    LIBRARY_FILTERS,
    STATE_WORDS,
    filterGames,
    type Game,
    type GameState,
    type LibraryFilter,
  } from "$lib/state/games";
  import { router } from "$lib/state/router.svelte";

  // Every game Afterhours knows, as a grid, filtered by where each stands on
  // this PC. Picking one selects it on the home rail.
  let { games }: { games: (Game & { state: GameState })[] } = $props();

  let filter: LibraryFilter = $state("all");
  let shown = $derived(filterGames(games, filter));

  const DOTS: Record<GameState, string> = {
    ready: DOT_COLORS.ready,
    update: DOT_COLORS.warn,
    missing: DOT_COLORS.off,
    coming: DOT_COLORS.soon,
  };

  function pick(game: Game) {
    consoleState.picked = games.findIndex((g) => g.id === game.id);
    router.go("home");
  }
</script>

<main use:staggerIn>
  <h1 class="t-view-title" data-enter>Library</h1>
  <div class="filters" role="radiogroup" aria-label="Filter" data-enter>
    {#each LIBRARY_FILTERS as f (f.id)}
      <button
        type="button"
        role="radio"
        aria-checked={filter === f.id}
        class="chip"
        onclick={() => (filter = f.id)}>{f.label}</button
      >
    {/each}
  </div>
  <div class="grid" data-enter>
    {#each shown as game (game.id)}
      <button
        type="button"
        class="game"
        class:dim={game.state === "missing" || game.state === "coming"}
        style="--tint: {game.tint}"
        onclick={() => pick(game)}
      >
        <span class="art" aria-hidden="true">{game.short}</span>
        <span class="name">{game.name}</span>
        <span class="state"
          ><span class="dot" style="background: {DOTS[game.state]}" aria-hidden="true"
          ></span>{STATE_WORDS[game.state]}</span
        >
      </button>
    {:else}
      <EmptyLine>No games in this filter</EmptyLine>
    {/each}
  </div>
</main>

<style>
  main {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: 28px var(--space-6) var(--space-6);
  }
  h1 {
    margin: 0;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chip {
    height: var(--control-height);
    padding: 0 16px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--graphite-outline);
    color: var(--ink);
    font-size: 14px;
  }
  .chip:hover {
    background: var(--hover);
  }
  .chip[aria-checked="true"] {
    background: var(--ink);
    color: var(--on-ink);
    border-color: var(--ink);
    font-weight: 700;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    gap: 24px 18px;
  }
  .game {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    text-align: left;
    color: var(--ink);
  }
  .art {
    aspect-ratio: 1 / 1;
    border-radius: 18px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: linear-gradient(150deg, rgba(var(--tint), 0.6), rgba(16, 16, 22, 0.95));
    display: grid;
    place-items: center;
    font-weight: 800;
    font-size: 30px;
    letter-spacing: 0.04em;
    margin-bottom: 4px;
  }
  .dim .art {
    background: linear-gradient(150deg, rgba(var(--tint), 0.22), rgba(16, 16, 22, 0.95));
  }
  .game:hover .art {
    border-color: rgba(255, 255, 255, 0.4);
  }
  .name {
    font-size: 15px;
    font-weight: 700;
    line-height: 1.3;
  }
  .state {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--ink-soft);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
</style>
