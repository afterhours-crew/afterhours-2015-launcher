<script lang="ts">
  import { untrack } from "svelte";
  import IconDots from "@tabler/icons-svelte/icons/dots";
  import { staggerIn } from "$lib/motion";
  import GameRail from "$lib/components/GameRail.svelte";
  import PlayButton from "$lib/components/PlayButton.svelte";
  import { consoleState } from "$lib/state/console.svelte";
  import { formatMoney } from "$lib/state/format";
  import { lastSession } from "$lib/state/garage";
  import {
    DOT_COLORS,
    exampleCards,
    heroFor,
    nfsCards,
    type Card,
    type Game,
    type GameState,
  } from "$lib/state/games";
  import type { LaunchBarModel, PlayAction } from "$lib/state/launchbar";
  import { current, records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { session } from "$lib/state/session.svelte";

  // The console home: a rail of games, the selected game's title and its
  // one button, and what is going on with it right now. The backdrop behind
  // it is the selected game's art (App.svelte).
  let {
    games,
    model,
    onPlay,
  }: {
    games: (Game & { state: GameState })[];
    model: LaunchBarModel;
    onPlay: (action: PlayAction) => void;
  } = $props();

  let index = $derived(Math.min(consoleState.picked, games.length - 1));
  let game = $derived(games[index]!);
  let hero = $derived(heroFor(game, game.state, game.example ? null : model));

  let profile = $derived(current(records.profile));
  let sessions = $derived(current(records.sessions)?.sessions ?? null);
  let last = $derived(lastSession(session.status, sessions, new Date()));
  $effect(() => {
    if (records.canSessions) untrack(() => void records.loadSessions());
  });

  let cards: Card[] = $derived(
    game.example
      ? exampleCards(game.state)
      : nfsCards({
          serverLine: model.stateLine,
          serverDot: model.dot,
          serverSummary: model.summary,
          level: profile?.reputation?.level ?? null,
          bank: profile?.bank ? formatMoney(profile.bank.balance) : null,
          cars: profile?.cars?.length ?? null,
          last: last ? { title: last.title, state: last.state, when: last.when } : null,
        }),
  );

  function open(i: number) {
    consoleState.picked = i;
    // Example games have no hub; only a real game opens one.
    if (!games[i]!.example) router.go("garage");
  }

  function primary() {
    const action = hero.primary.action;
    if (action.kind === "play" && action.action) onPlay(action.action);
    else if (action.kind === "go") router.go(action.view);
  }
</script>

<main use:staggerIn>
  <div data-enter>
    <GameRail
      {games}
      selected={index}
      onSelect={(i) => (consoleState.picked = i)}
      onOpen={open}
      onLibrary={() => router.go("library")}
    />
  </div>

  <section class="hero ah-on-art" aria-label={game.name} data-enter>
    <span class="kicker">
      {#if hero.dot}<span class="dot" style="background: {DOT_COLORS[hero.dot]}" aria-hidden="true"
        ></span>{/if}{hero.kicker}
    </span>
    <h1>{game.name}</h1>
    <p class="body">{hero.body}</p>
    <div class="actions">
      {#if hero.primary.accent}
        <PlayButton
          label={hero.primary.label}
          disabled={hero.primary.disabled}
          busy={hero.primary.busy}
          title={hero.primary.title}
          onclick={primary}
        />
      {:else}
        <button
          type="button"
          class="light"
          disabled={hero.primary.disabled}
          title={hero.primary.title ?? undefined}
          onclick={primary}>{hero.primary.label}</button
        >
      {/if}
      {#if !game.example}
        <button
          type="button"
          class="round"
          aria-label="Open {game.name}"
          title="Open"
          onclick={() => open(index)}><IconDots size={22} stroke={1.8} aria-hidden="true" /></button
        >
      {/if}
      {#if hero.meta}<span class="t-data meta">{hero.meta}</span>{/if}
    </div>
  </section>

  <section class="now" aria-label="Right now" data-enter>
    <h2 class="t-panel-title">Right now</h2>
    <div class="cards">
      {#each cards as card (card.kicker)}
        <button
          type="button"
          class="card"
          disabled={card.go === null}
          onclick={() => card.go && router.go(card.go)}
        >
          <span class="card-kicker">
            {#if card.dot}<span
                class="dot"
                style="background: {DOT_COLORS[card.dot]}"
                aria-hidden="true"
              ></span>{/if}{card.kicker}
          </span>
          <span class="card-title">{card.title}</span>
          <span class="card-sub">{card.sub}</span>
        </button>
      {/each}
    </div>
  </section>
</main>

<style>
  main {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    padding: 28px var(--space-6) var(--launchbar-bottom);
  }
  .hero {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    justify-content: center;
    max-width: 720px;
  }
  .kicker {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
    font-weight: 600;
    color: var(--ink-soft);
  }
  h1 {
    margin: 10px 0 0;
    font-size: 56px;
    line-height: 1.05;
    font-weight: 800;
    letter-spacing: -0.01em;
  }
  .body {
    margin: 12px 0 0;
    max-width: 540px;
    font-size: 18px;
    line-height: 1.5;
    color: var(--ink);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-top: 26px;
  }
  .light {
    height: var(--play-height);
    min-width: var(--play-min-width);
    padding: 0 28px;
    border-radius: var(--radius-pill);
    background: var(--ink);
    color: var(--on-ink);
    font-size: 17px;
    font-weight: 700;
  }
  .light:disabled {
    background: var(--graphite-raised);
    color: var(--ink-faint);
  }
  .round {
    width: var(--play-height);
    height: var(--play-height);
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--ink);
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(255, 255, 255, 0.08);
  }
  .round:hover {
    background: var(--hover);
  }
  .meta {
    margin-left: 8px;
    color: var(--ink-soft);
  }
  .now h2 {
    margin: 0 0 12px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--space-4);
  }
  .card {
    min-height: 140px;
    box-sizing: border-box;
    padding: 18px 20px;
    border-radius: 16px;
    background: rgba(29, 30, 33, 0.86);
    border: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    color: var(--ink);
  }
  .card:hover:not(:disabled) {
    border-color: rgba(255, 255, 255, 0.3);
  }
  .card:disabled {
    cursor: default;
  }
  .card-kicker {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--ink-soft);
  }
  .card-title {
    margin-top: 10px;
    font-size: 22px;
    font-weight: 700;
  }
  .card-sub {
    margin-top: auto;
    padding-top: 8px;
    font-size: 14px;
    line-height: 1.4;
    color: var(--ink-soft);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
</style>
