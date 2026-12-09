<script lang="ts">
  import IconArrowLeft from "@tabler/icons-svelte/icons/arrow-left";
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import garage from "$lib/../assets/backdrops/garage-home.jpg";
  import { staggerIn } from "$lib/motion";
  import { SUPPORTED, railStep, type Game } from "$lib/state/games";
  import { library } from "$lib/state/library.svelte";
  import { router } from "$lib/state/router.svelte";

  // The supported games, as large covers in a row. Picking one that is not
  // added yet starts its setup; one already added is selected on the home.
  let selected = $state(0);
  let covers: HTMLButtonElement[] = $state([]);

  function pick(game: Game, index: number) {
    if (index !== selected) {
      selected = index;
      return;
    }
    if (library.added.has(game.id)) {
      const added = SUPPORTED.filter((g) => library.added.has(g.id));
      library.picked = added.findIndex((g) => g.id === game.id);
      router.go("home");
    } else {
      router.go("setup");
    }
  }

  function keydown(event: KeyboardEvent, index: number) {
    const next = railStep(index, event.key, SUPPORTED.length);
    if (next === null) return;
    event.preventDefault();
    selected = next;
    covers[next]?.focus();
  }

  let game = $derived(SUPPORTED[selected]!);
  let added = $derived(library.added.has(game.id));
</script>

<main use:staggerIn>
  <div class="head" data-enter>
    <button
      type="button"
      class="back"
      aria-label="Back to games"
      title="Back to games"
      onclick={() => router.go("home")}
      ><IconArrowLeft size={18} stroke={1.8} aria-hidden="true" /></button
    >
    <div>
      <h1>Add a game</h1>
      <p class="t-caption">Games Afterhours can set up and run on your own server.</p>
    </div>
  </div>

  <div class="row">
    <div class="covers" role="group" aria-label="Supported games" data-enter>
      {#each SUPPORTED as g, index (g.id)}
        {@const on = index === selected}
        <button
          type="button"
          class="cover"
          class:on
          bind:this={covers[index]}
          tabindex={on ? 0 : -1}
          aria-pressed={on}
          aria-label="{g.name}{library.added.has(g.id) ? ', added' : ''}"
          style="--tint: {g.tint}"
          onclick={() => pick(g, index)}
          onkeydown={(e) => keydown(e, index)}
        >
          {#if g.art === "garage"}<img src={garage} alt="" />{/if}
          <span class="shade" aria-hidden="true"></span>
          <span class="cover-name">{g.name}</span>
          {#if library.added.has(g.id)}<span class="added"
              ><IconCheck size={14} stroke={2} aria-hidden="true" />Added</span
            >{/if}
        </button>
      {/each}
    </div>

    <section class="detail" aria-label={game.name} data-enter>
      <h2>{game.name}</h2>
      <p class="body">{game.blurb}</p>
      <ul class="needs">
        <li>Your own copy of the game, installed</li>
        <li>The supported game version; setup checks it</li>
        <li>Nothing in the game folder is changed</li>
      </ul>
      <button type="button" class="big" onclick={() => pick(game, selected)}>
        {added ? "Go to game" : "Set up"}
      </button>
    </section>
  </div>
</main>

<style>
  main {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    padding: 28px var(--space-6) var(--space-6);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .head p {
    margin: 4px 0 0;
  }
  h1 {
    margin: 0;
    font-size: 32px;
    font-weight: 800;
  }
  .back {
    flex: 0 0 auto;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ink);
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.06);
  }
  .back:hover {
    background: var(--hover);
  }
  .row {
    flex: 1 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 32px 56px;
  }
  .covers {
    display: flex;
    gap: 20px;
    align-items: center;
    min-height: 330px;
  }
  .cover {
    position: relative;
    width: 200px;
    aspect-ratio: 3 / 4;
    border-radius: 20px;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: linear-gradient(160deg, rgba(var(--tint), 0.6), rgba(16, 16, 22, 0.95));
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: 16px;
    text-align: left;
    color: var(--ink);
    transition:
      width 160ms ease-out,
      box-shadow 160ms ease-out;
  }
  .cover.on {
    width: 240px;
    border: 2px solid var(--ink);
    box-shadow: 0 18px 50px rgba(0, 0, 0, 0.6);
  }
  .cover img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 46% 58%;
  }
  .shade {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(180deg, rgba(0, 0, 0, 0) 35%, rgba(8, 8, 11, 0.92) 100%),
      linear-gradient(160deg, rgba(var(--tint), 0.35), rgba(0, 0, 0, 0) 60%);
  }
  .cover-name {
    position: relative;
    font-size: 20px;
    font-weight: 800;
    line-height: 1.15;
  }
  .added {
    position: absolute;
    top: 12px;
    right: 12px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    background: var(--ink);
    color: var(--on-ink);
    font-size: 12px;
    font-weight: 700;
  }
  .detail {
    flex: 1 1 360px;
    max-width: 560px;
  }
  h2 {
    margin: 0;
    font-size: 28px;
    font-weight: 800;
  }
  .body {
    margin: 8px 0 0;
    font-size: 17px;
    line-height: 1.5;
  }
  .needs {
    margin: 14px 0 0;
    padding-left: 20px;
    color: var(--ink-soft);
    font-size: 15px;
    line-height: 1.7;
  }
  .big {
    margin-top: 22px;
    height: var(--play-height);
    min-width: var(--play-min-width);
    padding: 0 28px;
    border-radius: var(--radius-pill);
    background: var(--play);
    color: var(--on-ink);
    font-size: 17px;
    font-weight: 700;
  }
  @media (prefers-reduced-motion: reduce) {
    .cover {
      transition: none;
    }
  }
</style>
