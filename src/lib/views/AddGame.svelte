<script lang="ts">
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import nfs16Cover from "$lib/../assets/covers/nfs16.jpg";
  import Button from "$lib/console/Button.svelte";
  import { navScope } from "$lib/console/focus";
  import "$lib/console/console.css";
  import { SUPPORTED, type Game } from "$lib/state/games";
  import { library } from "$lib/state/library.svelte";
  import { router } from "$lib/state/router.svelte";

  // Add a game, laid out as the console's game rows: each supported game as
  // a cover in a row; the highlighted one grows, ringed, with its name and
  // state under it. Cross on a cover opens its page (the cover, what the
  // game is, what setup needs) with Set Up; Circle goes back to the rows.
  // A game already added offers Go to Game instead.
  const COVERS: Record<string, string> = { nfs16: nfs16Cover };
  const FACTS: Record<string, string> = { nfs16: "Ghost Games · 2015 · Racing" };

  let open = $state<Game | null>(null);
  let opener: HTMLElement | null = null;
  let isAdded = (game: Game) => library.added.has(game.id);

  function show(game: Game, from: HTMLElement) {
    opener = from;
    open = game;
  }

  function close() {
    open = null;
    const back = opener;
    requestAnimationFrame(() => back?.isConnected && back.focus());
  }

  function go(game: Game) {
    if (isAdded(game)) {
      const added = SUPPORTED.filter(isAdded);
      library.picked = added.findIndex((g) => g.id === game.id);
      router.go("home");
    } else {
      router.go("setup");
    }
  }
</script>

<div class="add" use:navScope={{ onBack: () => (open ? close() : router.go("home")) }}>
  {#if !open}
    <section class="rows ps-enter" aria-label="Supported games">
      <h2>Supported Games</h2>
      <div class="row" data-nav-group>
        {#each SUPPORTED as game (game.id)}
          <div class="slot">
            <button
              type="button"
              class="cover"
              data-nav
              aria-label="{game.name}{isAdded(game) ? ', in your games' : ''}"
              style="--tint: {game.tint}"
              onclick={(e) => show(game, e.currentTarget)}
            >
              {#if COVERS[game.id]}
                <img src={COVERS[game.id]} alt="" />
              {:else}
                <span class="short">{game.short}</span>
              {/if}
              {#if isAdded(game)}<span class="badge" aria-hidden="true"
                  ><IconCheck size={14} stroke={2.4} /></span
                >{/if}
            </button>
            <span class="caption" aria-hidden="true">
              <span class="name">{game.name}</span>
              <span class="state">{isAdded(game) ? "In your games" : "Ready to set up"}</span>
            </span>
          </div>
        {/each}
      </div>
    </section>
  {:else}
    {@const game = open}
    <section class="page ps-enter" aria-label={game.name}>
      {#if COVERS[game.id]}
        <img class="wash" src={COVERS[game.id]} alt="" aria-hidden="true" />
      {/if}
      <div class="art">
        {#if COVERS[game.id]}
          <img src={COVERS[game.id]} alt="{game.name} cover" />
        {:else}
          <span class="short">{game.short}</span>
        {/if}
      </div>
      <div class="info">
        <h1>{game.name}</h1>
        {#if FACTS[game.id]}<p class="facts">{FACTS[game.id]}</p>{/if}
        <p class="blurb">{game.blurb}</p>
        <div class="buttons">
          <Button
            label={isAdded(game) ? "Go to Game" : "Set Up"}
            wide
            primary
            onclick={() => go(game)}
          />
        </div>
        <h2>Before you start</h2>
        <ul class="needs">
          <li>
            <IconCheck size={16} stroke={2} aria-hidden="true" />Your own copy of the game,
            installed
          </li>
          <li>
            <IconCheck size={16} stroke={2} aria-hidden="true" />The supported game version; setup
            checks it
          </li>
          <li>
            <IconCheck size={16} stroke={2} aria-hidden="true" />Nothing in the game folder is
            changed
          </li>
        </ul>
      </div>
    </section>
  {/if}
</div>

<style>
  .add {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    color: var(--ps-text);
  }

  /* ---------- The rows ---------- */
  .rows {
    padding: 22px 69px 0;
  }
  h2 {
    margin: 0 0 24px;
    font-size: 16px;
    font-weight: 500;
  }
  .row {
    display: flex;
    gap: 18px;
    /* Room for the highlighted cover to grow and its ring. */
    padding: 22px 14px 4px;
    margin: -22px -14px -4px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .slot {
    flex: 0 0 auto;
    width: 186px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .cover {
    position: relative;
    width: 186px;
    height: 248px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: linear-gradient(150deg, rgba(var(--tint), 0.55), rgba(16, 16, 22, 0.95));
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
    transform-origin: 50% 100%;
    transition: transform 220ms var(--ps-ease);
  }
  .cover img {
    width: 100%;
    height: 100%;
    border-radius: inherit;
    object-fit: cover;
  }
  .short {
    font-size: 30px;
    font-weight: 800;
    letter-spacing: 0.04em;
  }
  /* The highlighted cover grows a little and takes the white ring with the
     light travelling round it, as the home's selected tile. */
  .cover:focus {
    transform: scale(1.05);
  }
  .cover::after {
    content: "";
    position: absolute;
    inset: -7px;
    border-radius: 15px;
    padding: 3px;
    opacity: 0;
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
  }
  .cover:focus::after {
    opacity: 1;
    transition: opacity var(--ps-arrive) var(--ps-ease) var(--ps-arrive-delay);
    animation: add-ring-lap 4s linear infinite;
  }
  @keyframes add-ring-lap {
    to {
      --ps-angle: 360deg;
    }
  }
  .badge {
    position: absolute;
    right: 8px;
    bottom: 8px;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: #f2f2f3;
    color: #121318;
  }
  /* Name and state show under the highlighted cover only. */
  .caption {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-top: 4px;
    opacity: 0;
    transform: translateY(-4px);
    transition:
      opacity 150ms var(--ps-ease),
      transform 200ms var(--ps-ease);
  }
  .slot:focus-within .caption {
    opacity: 1;
    transform: none;
    transition-delay: var(--ps-arrive-delay);
  }
  .name {
    font-size: 15px;
  }
  .state {
    font-size: 12px;
    color: var(--ps-soft);
  }

  /* ---------- A game's page ---------- */
  .page {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: 240px minmax(0, 560px);
    align-content: start;
    gap: 44px;
    padding: 26px 69px 24px;
    overflow: hidden;
  }
  /* The cover again, large and soft behind the page, fading to the left. */
  .wash {
    position: absolute;
    right: -6%;
    top: -10%;
    width: 64%;
    height: auto;
    opacity: 0.32;
    filter: blur(28px) saturate(1.2);
    pointer-events: none;
    /* Soft on every side, so no edge of the page shows. */
    -webkit-mask-image: radial-gradient(closest-side, #000 35%, transparent);
    mask-image: radial-gradient(closest-side, #000 35%, transparent);
  }
  .art {
    position: relative;
    width: 240px;
    height: 320px;
    border-radius: 12px;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: #0c0d10;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
  }
  .art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .info {
    position: relative;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  h1 {
    margin: 4px 0 0;
    font-size: 34px;
    line-height: 1.1;
    font-weight: 600;
  }
  .facts {
    margin: 8px 0 0;
    font-size: 13px;
    color: var(--ps-soft);
  }
  .blurb {
    margin: 16px 0 0;
    font-size: 16px;
    line-height: 1.5;
  }
  .buttons {
    display: flex;
    gap: 12px;
    margin: 24px 0 30px;
  }
  .info h2 {
    margin: 0 0 8px;
    font-size: 13px;
    color: var(--ps-soft);
    font-weight: 400;
  }
  .needs {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
  }
  .needs li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 0;
    border-bottom: 1px solid var(--ps-line);
    font-size: 15px;
  }
  .needs li :global(svg) {
    flex: 0 0 auto;
    color: var(--ps-soft);
  }
  @media (prefers-reduced-motion: reduce) {
    .cover,
    .caption {
      transition: none;
    }
    .cover:focus::after {
      animation: none;
    }
  }
</style>
