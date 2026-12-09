<script lang="ts">
  import IconPlus from "@tabler/icons-svelte/icons/plus";
  import { STATE_WORDS, railStep, type Game, type GameState } from "$lib/state/games";

  // The row of large tiles on the console home: one per added game, then
  // Add. The row slides so the selected tile always stands first, at the
  // page margin, with the one before it peeking in from the left. The
  // selected tile is larger and ringed. Arrow keys, Home and End move along
  // the row (one tab stop, roving focus); Enter plays the selected game, as
  // a console's confirm button does. A click selects a tile; a click on the
  // selected one opens it: the game's page, or the supported list.
  let {
    games,
    icons,
    selected,
    onSelect,
    onOpen,
    onEnter,
  }: {
    games: (Game & { state: GameState })[];
    /** The games' own icons, by id; letters until one is read. */
    icons: Record<string, string>;
    /** The selected tile; `games.length` is Add. */
    selected: number;
    onSelect: (index: number) => void;
    onOpen: (index: number) => void;
    /** Enter on the selected tile: Play a game, or open the supported list. */
    onEnter: (index: number) => void;
  } = $props();

  /** An unselected tile's side and the gap between tiles. */
  const SIDE = 167;
  const GAP = 11;

  let tiles: HTMLButtonElement[] = $state([]);
  let count = $derived(games.length + 1);
  let addIndex = $derived(games.length);
  let shift = $derived(selected * (SIDE + GAP));

  function keydown(event: KeyboardEvent, index: number) {
    if (event.key === "Enter") {
      event.preventDefault();
      onEnter(index);
      return;
    }
    const next = railStep(index, event.key, count);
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

<div class="rail" role="group" aria-label="Your games">
  <div class="track" style="transform: translateX(-{shift}px)">
    {#each games as game, index (game.id)}
      {@const on = index === selected}
      <button
        type="button"
        class="tile"
        class:on
        class:has-icon={!!icons[game.id]}
        bind:this={tiles[index]}
        tabindex={on ? 0 : -1}
        aria-pressed={on}
        aria-label="{game.name}, {STATE_WORDS[game.state]}"
        title={on ? "Open" : game.name}
        style="--tint: {game.tint}"
        onclick={() => press(index)}
        onkeydown={(e) => keydown(e, index)}
      >
        {#if icons[game.id]}
          <img src={icons[game.id]} alt="" />
        {:else}
          <span class="short" aria-hidden="true">{game.short}</span>
        {/if}
        {#if game.state !== "ready"}<span
            class="badge"
            class:warn={game.state === "update"}
            aria-hidden="true"
          ></span>{/if}
      </button>
    {/each}
    <button
      type="button"
      class="tile add"
      class:on={selected === addIndex}
      bind:this={tiles[addIndex]}
      tabindex={selected === addIndex ? 0 : -1}
      aria-pressed={selected === addIndex}
      aria-label="Add a game"
      title="Add a game"
      onclick={() => press(addIndex)}
      onkeydown={(e) => keydown(e, addIndex)}
    >
      <IconPlus size={selected === addIndex ? 52 : 44} stroke={1.4} aria-hidden="true" />
    </button>
  </div>
</div>

<style>
  .rail {
    /* Room for the selected tile's ring; the row runs off both edges. */
    padding: 32px 0 0;
    overflow: hidden;
  }
  .track {
    display: flex;
    align-items: center;
    gap: 11px;
    padding-left: 69px;
    height: 214px;
    transition: transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .tile {
    position: relative;
    flex: 0 0 auto;
    width: 167px;
    height: 167px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    color: var(--ink);
    background: linear-gradient(150deg, rgba(var(--tint), 0.55), rgba(16, 16, 22, 0.95));
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    outline: 3px solid transparent;
    outline-offset: 4px;
    transition:
      width 220ms ease-out,
      height 220ms ease-out,
      outline-color 160ms ease-out;
  }
  .tile.on {
    width: 196px;
    height: 196px;
    /* 16 px to the tile before, 19 px to the one after, as measured. */
    margin: 0 8px 0 5px;
    border-radius: 10px;
    outline-color: var(--ring);
  }
  .tile:focus-visible {
    outline-color: var(--ink);
  }
  .tile.has-icon {
    overflow: hidden;
    background: #000;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .short {
    font-weight: 800;
    font-size: 30px;
    letter-spacing: 0.04em;
  }
  .on .short {
    font-size: 36px;
  }
  .add {
    background: rgba(38, 39, 43, 0.8);
    border: 1px solid rgba(255, 255, 255, 0.12);
  }
  .badge {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid var(--floor);
    background: var(--ink-faint);
  }
  .badge.warn {
    background: var(--status-warn);
  }
  @media (prefers-reduced-motion: reduce) {
    .track,
    .tile {
      transition: none;
    }
  }
</style>
