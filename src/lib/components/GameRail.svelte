<script lang="ts">
  import IconPlus from "@tabler/icons-svelte/icons/plus";
  import { STATE_WORDS, railStep, type Game, type GameState } from "$lib/state/games";

  // The row of tiles at the top of the console home: one per added game,
  // then Add. The selected tile is larger, with its name beside it. Arrow
  // keys, Home and End move along the row (one tab stop, roving focus);
  // pressing the selected tile opens it: a game's hub, or the supported list.
  let {
    games,
    icons,
    selected,
    onSelect,
    onOpen,
  }: {
    games: (Game & { state: GameState })[];
    /** The games' own icons, by id; letters until one is read. */
    icons: Record<string, string>;
    /** The selected tile; `games.length` is Add. */
    selected: number;
    onSelect: (index: number) => void;
    onOpen: (index: number) => void;
  } = $props();

  let tiles: HTMLButtonElement[] = $state([]);
  let count = $derived(games.length + 1);
  let addIndex = $derived(games.length);

  function keydown(event: KeyboardEvent, index: number) {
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
  {#each games as game, index (game.id)}
    {@const on = index === selected}
    <div class="slot">
      <button
        type="button"
        class="tile"
        class:on
        class:has-icon={!!icons[game.id]}
        bind:this={tiles[index]}
        tabindex={on ? 0 : -1}
        aria-pressed={on}
        aria-label="{game.name}, {STATE_WORDS[game.state]}"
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
      {#if on}
        <div class="label">
          <span class="name">{game.name}</span>
          <span class="t-caption">{game.place}</span>
        </div>
      {/if}
    </div>
  {/each}
  {#if games.length > 0}<span class="rule" aria-hidden="true"></span>{/if}
  <div class="slot">
    <button
      type="button"
      class="tile add"
      class:on={selected === addIndex}
      bind:this={tiles[addIndex]}
      tabindex={selected === addIndex ? 0 : -1}
      aria-pressed={selected === addIndex}
      aria-label="Add a game"
      onclick={() => press(addIndex)}
      onkeydown={(e) => keydown(e, addIndex)}
    >
      <IconPlus size={selected === addIndex ? 44 : 32} stroke={1.6} aria-hidden="true" />
    </button>
    {#if selected === addIndex}
      <div class="label">
        <span class="name">Add a game</span>
        <span class="t-caption">From the supported games</span>
      </div>
    {/if}
  </div>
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
  /* The game's own icon sits on a quiet tile, not on its colour. */
  .tile.has-icon,
  .tile.has-icon.on {
    background: var(--graphite-raised);
  }
  .tile:hover:not(.on) {
    border-color: rgba(255, 255, 255, 0.4);
  }
  /* The game's icon is its own full tile, clipped to the tile's corners. */
  .tile.has-icon {
    overflow: hidden;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .short {
    font-weight: 800;
    font-size: 22px;
    letter-spacing: 0.04em;
  }
  .on .short {
    font-size: 30px;
  }
  .add {
    background: rgba(38, 39, 43, 0.85);
  }
  .add.on {
    background: var(--graphite-raised);
  }
  .badge {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    border: 2px solid var(--floor);
    background: var(--ink-faint);
  }
  .badge.warn {
    background: var(--status-warn);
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
  @media (prefers-reduced-motion: reduce) {
    .tile {
      transition: none;
    }
  }
</style>
