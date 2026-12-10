<script lang="ts">
  import "$lib/console/console.css";
  import IconPlus from "@tabler/icons-svelte/icons/plus";
  import IconSettings from "@tabler/icons-svelte/icons/settings";
  import { STATE_WORDS, railStep, type Game, type GameState, type RailEnd } from "$lib/state/games";

  // The row of large tiles on the console home: one per added game, then
  // Add (while a supported game is still to be added) and Settings. The row
  // slides so the selected tile always stands first, at the page margin,
  // with the one before it peeking in from the left. The selected tile is
  // larger and ringed. Arrow keys, Home and End move along the row (one tab
  // stop, roving focus); Enter, Down, or a click on the selected tile opens
  // it: the game's hub, the supported list, or Settings.
  let {
    games,
    ends,
    icons,
    selected,
    onSelect,
    onOpen,
  }: {
    games: (Game & { state: GameState })[];
    /** The tiles after the games (games.ts: railEnds). */
    ends: RailEnd[];
    /** The games' own icons, by id; letters until one is read. */
    icons: Record<string, string>;
    /** The selected tile: a game's index, or `games.length +` an end's. */
    selected: number;
    onSelect: (index: number) => void;
    /** Enter, Down or a click on the selected tile. */
    onOpen: (index: number) => void;
  } = $props();

  /** An unselected tile's side and the gap between tiles. */
  const SIDE = 167;
  const GAP = 11;
  const END_LABELS: Record<RailEnd, string> = { add: "Add a game", settings: "Settings" };

  let tiles: HTMLButtonElement[] = $state([]);
  let count = $derived(games.length + ends.length);
  let shift = $derived(selected * (SIDE + GAP));

  // The selected tile holds the highlight from the start, so the arrows,
  // Enter and a controller act on the row at once.
  // Coming back from a page, the page's own highlight goes only after the
  // row is drawn, so the row looks again a moment later.
  $effect(() => {
    const tile = tiles[selected];
    if (!tile) return;
    const grab = () => {
      if (document.activeElement === document.body || !document.activeElement) {
        tile.focus({ preventScroll: true });
      }
    };
    grab();
    const later = setTimeout(grab, 60);
    return () => clearTimeout(later);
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
    if (event.key === "Enter" || event.key === "ArrowDown") {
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
    {#each ends as end, i (end)}
      {@const index = games.length + i}
      {@const on = index === selected}
      <button
        type="button"
        class="tile end"
        class:on
        bind:this={tiles[index]}
        tabindex={on ? 0 : -1}
        aria-pressed={on}
        aria-label={END_LABELS[end]}
        onclick={() => press(index)}
        onkeydown={(e) => keydown(e, index)}
      >
        {#if end === "add"}
          <IconPlus size={on ? 52 : 44} stroke={1.4} aria-hidden="true" />
        {:else}
          <IconSettings size={on ? 50 : 42} stroke={1.4} aria-hidden="true" />
        {/if}
      </button>
    {/each}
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
  .end {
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
