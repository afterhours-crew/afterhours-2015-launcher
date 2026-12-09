<script lang="ts">
  import IconLayoutGrid from "@tabler/icons-svelte/icons/layout-grid";
  import { DOT_COLORS, STATE_WORDS, railStep, type Game, type GameState } from "$lib/state/games";

  // The row of game tiles at the top of the console home. The selected tile
  // is larger, with the game's name beside it. Arrow keys move along the rail
  // (one tab stop, roving focus); pressing the selected tile opens its hub.
  // The Library tile closes the row.
  let {
    games,
    selected,
    onSelect,
    onOpen,
    onLibrary,
  }: {
    games: (Game & { state: GameState })[];
    selected: number;
    onSelect: (index: number) => void;
    onOpen: (index: number) => void;
    onLibrary: () => void;
  } = $props();

  let tiles: HTMLButtonElement[] = $state([]);

  const BADGE: Record<GameState, string | null> = {
    ready: null,
    update: DOT_COLORS.warn,
    missing: DOT_COLORS.off,
    coming: DOT_COLORS.soon,
  };

  function keydown(event: KeyboardEvent, index: number) {
    const next = railStep(index, event.key, games.length);
    if (next === null) return;
    event.preventDefault();
    onSelect(next);
    tiles[next]?.focus();
  }

  function press(index: number) {
    if (index === selected) onOpen(index);
    else onSelect(index);
  }
</script>

<div class="rail" role="group" aria-label="Games">
  {#each games as game, index (game.id)}
    {@const on = index === selected}
    <div class="slot">
      <button
        type="button"
        class="tile"
        class:on
        bind:this={tiles[index]}
        tabindex={on ? 0 : -1}
        aria-pressed={on}
        aria-label="{game.name}, {STATE_WORDS[game.state]}"
        title={on ? "Open" : undefined}
        style="--tint: {game.tint}"
        onclick={() => press(index)}
        onkeydown={(e) => keydown(e, index)}
      >
        <span class="short" aria-hidden="true">{game.short}</span>
        {#if BADGE[game.state]}<span
            class="badge"
            style="background: {BADGE[game.state]}"
            aria-hidden="true"
          ></span>{/if}
      </button>
      {#if on}
        <div class="label">
          <span class="name">{game.name}</span>
          <span class="t-caption">{game.place}</span>
        </div>
      {/if}
    </div>
  {/each}
  <span class="rule" aria-hidden="true"></span>
  <button type="button" class="tile library" aria-label="Library" onclick={onLibrary}>
    <IconLayoutGrid size={30} stroke={1.6} aria-hidden="true" />
  </button>
</div>

<style>
  .rail {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    min-height: 120px;
  }
  .slot {
    display: flex;
    align-items: flex-start;
    gap: 18px;
  }
  .tile {
    position: relative;
    flex: 0 0 auto;
    width: 84px;
    height: 84px;
    border-radius: 18px;
    display: grid;
    place-items: center;
    color: var(--ink);
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: linear-gradient(150deg, rgba(var(--tint), 0.4), rgba(16, 16, 22, 0.95));
    transition:
      width 160ms ease-out,
      height 160ms ease-out,
      box-shadow 160ms ease-out;
  }
  .tile.on {
    width: 120px;
    height: 120px;
    border-radius: 22px;
    border: 2px solid var(--ink);
    background: linear-gradient(150deg, rgba(var(--tint), 0.7), rgba(16, 16, 22, 0.95));
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
  }
  .tile:hover:not(.on) {
    border-color: rgba(255, 255, 255, 0.4);
  }
  .short {
    font-weight: 800;
    font-size: 22px;
    letter-spacing: 0.04em;
  }
  .on .short {
    font-size: 30px;
  }
  .badge {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid var(--floor);
  }
  .label {
    padding-top: 30px;
    width: 230px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .name {
    font-size: 19px;
    font-weight: 700;
  }
  .rule {
    width: 1px;
    height: 64px;
    margin: 10px 4px 0;
    background: rgba(255, 255, 255, 0.18);
  }
  .library {
    background: var(--graphite-raised);
  }
  @media (prefers-reduced-motion: reduce) {
    .tile {
      transition: none;
    }
  }
</style>
