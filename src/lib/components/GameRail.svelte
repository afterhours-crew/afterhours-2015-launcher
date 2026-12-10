<script lang="ts">
  import "$lib/console/console.css";
  import IconPlus from "@tabler/icons-svelte/icons/plus";
  import { STATE_WORDS, railStep, type Game, type GameState } from "$lib/state/games";

  // The row of large tiles on the console home: one per added game, then
  // Add. The row slides so the selected tile always stands first, at the
  // page margin, with the one before it peeking in from the left. The
  // selected tile is larger and ringed. Arrow keys, Home and End move along
  // the row (one tab stop, roving focus); Enter, Down, or a click on the
  // selected tile opens it: the game's hub, or the supported list.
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
    /** Enter on the selected tile: a game's hub, or the supported list. */
    onEnter: (index: number) => void;
  } = $props();

  /** An unselected tile's side and the gap between tiles. */
  const SIDE = 167;
  const GAP = 11;

  let tiles: HTMLButtonElement[] = $state([]);
  let count = $derived(games.length + 1);
  let addIndex = $derived(games.length);
  let shift = $derived(selected * (SIDE + GAP));

  // The selected tile holds the highlight from the start, so the arrows,
  // Enter and a controller act on the row at once.
  $effect(() => {
    const tile = tiles[selected];
    if (tile && (document.activeElement === document.body || !document.activeElement)) {
      tile.focus({ preventScroll: true });
    }
  });

  /** Moves along the row from outside it (Home.svelte: nothing highlighted). */
  export function step(key: string): boolean {
    const next = railStep(selected, key, count);
    if (next === null) return false;
    onSelect(next);
    tiles[next]?.focus({ preventScroll: true });
    return true;
  }

  function keydown(event: KeyboardEvent, index: number) {
    if (event.key === "Enter") {
      event.preventDefault();
      onEnter(index);
      return;
    }
    // Down opens the selected tile too.
    if (event.key === "ArrowDown") {
      event.preventDefault();
      onOpen(index);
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
  }
  /* The selected tile's ring: white, with a brighter light travelling
     round it, as the console's selection (one lap every 4 s). */
  .tile.on::after {
    content: "";
    position: absolute;
    inset: -7px;
    border-radius: 15px;
    padding: 3px;
    pointer-events: none;
    background: conic-gradient(
      from var(--ps-angle),
      rgba(255, 255, 255, 0.78) 0deg,
      rgba(255, 255, 255, 0.78) 200deg,
      #fff 265deg,
      rgba(255, 255, 255, 0.78) 330deg
    );
    -webkit-mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    mask-composite: exclude;
    animation:
      ps-fade 150ms var(--ps-ease) 50ms both,
      ps-ring-lap 4s linear infinite;
  }
  @keyframes ps-ring-lap {
    to {
      --ps-angle: 360deg;
    }
  }
  .tile:focus-visible {
    outline-color: var(--ink);
  }
  .tile.has-icon {
    background: #000;
  }
  img {
    width: 100%;
    height: 100%;
    border-radius: inherit;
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
  /* No edge: a soft top-lit gradient, as the console's own tiles. */
  .add {
    background: linear-gradient(rgba(74, 76, 86, 0.82), rgba(30, 31, 36, 0.86));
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
