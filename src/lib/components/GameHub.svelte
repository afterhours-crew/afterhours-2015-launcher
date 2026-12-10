<script lang="ts">
  import "$lib/console/console.css";
  import IconCar from "@tabler/icons-svelte/icons/car";
  import IconDots from "@tabler/icons-svelte/icons/dots";
  import IconFlag3 from "@tabler/icons-svelte/icons/flag-3";
  import IconHistory from "@tabler/icons-svelte/icons/history";
  import IconPlus from "@tabler/icons-svelte/icons/plus";
  import IconSettings from "@tabler/icons-svelte/icons/settings";
  import IconPlay from "@tabler/icons-svelte/icons/player-play-filled";
  import IconServer2 from "@tabler/icons-svelte/icons/server-2";
  import IconStop from "@tabler/icons-svelte/icons/player-stop-filled";
  import Avatar from "./Avatar.svelte";
  import { navScope } from "$lib/console/focus";
  import { featureReady } from "$lib/state/capabilities";
  import { carName } from "$lib/state/cars";
  import { FACTS } from "$lib/state/covers";
  import { lastSession } from "$lib/state/garage";
  import { STATE_WORDS, type Game, type GameState, type RailEnd } from "$lib/state/games";
  import type { LaunchBarModel, PlayAction } from "$lib/state/launchbar";
  import { driverCard } from "$lib/state/profile";
  import { current, records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import type { Section, View } from "$lib/state/routes";
  import { session } from "$lib/state/session.svelte";
  import { storySummary } from "$lib/state/story";
  import { followStory } from "$lib/state/story-follow.svelte";

  // A game's hub, as the console's: Cross on a game's tile shrinks the row
  // of tiles to small icons at the top and shows the game below them: its
  // name, Play, and cards for what is worth knowing before playing (the
  // driver, the story, the last session, the server, the car). A card opens
  // that section of the game's page; Options (O, the Menu button) opens the
  // page itself. The whole row stays in view, smaller: left and right along
  // it change game, and Add and Settings at its end open their pages.
  // Circle grows the row back.
  let {
    games,
    ends,
    icons,
    selected,
    model,
    onSelect,
    onOpen,
    onPlay,
    onClose,
  }: {
    games: (Game & { state: GameState })[];
    ends: RailEnd[];
    icons: Record<string, string>;
    selected: number;
    model: LaunchBarModel;
    onSelect: (index: number) => void;
    /** Cross on a tile of the row (App.svelte). */
    onOpen: (index: number) => void;
    onPlay: (action: PlayAction) => void;
    onClose: () => void;
  } = $props();

  let game = $derived(games[selected] ?? games[0]!);

  let profile = $derived(current(records.profile));
  let card = $derived(profile ? driverCard(profile, new Date()) : null);
  let car = $derived(profile?.cars?.find((c) => c.location === "active") ?? null);
  let sessions = $derived(current(records.sessions)?.sessions ?? null);
  let last = $derived(lastSession(session.status, sessions, new Date()));

  followStory();
  let story = $derived(current(records.story));
  let summary = $derived(story ? storySummary(story) : null);
  let storyLine = $derived.by(() => {
    if (!featureReady(session.info?.server, "story")) return "Not read yet";
    if (!summary) return "Reading…";
    if (summary.complete) return "Prologue complete";
    return summary.started ? `${summary.done} of ${summary.total} done` : "Not started";
  });

  let serverState = $derived(model.stateLine.split(" · ")[0] ?? model.stateLine);
  let live = $derived(model.play.action === "stop");

  const go =
    (view: View, section: Section | null = null) =>
    () =>
      router.go(view, section);

  function play() {
    if (model.play.action && !model.play.disabled) onPlay(model.play.action);
  }
</script>

<div class="hub" use:navScope={{ onBack: onClose }}>
  <div class="strip" role="group" aria-label="Your games" data-nav-group data-nav-current>
    {#each games as g, i (g.id)}
      <button
        type="button"
        class="mini"
        class:on={i === selected}
        data-nav
        data-nav-quiet
        aria-current={i === selected ? "true" : undefined}
        aria-label="{g.name}, {STATE_WORDS[g.state]}"
        style="--tint: {g.tint}"
        onfocus={() => onSelect(i)}
      >
        {#if icons[g.id]}<img src={icons[g.id]} alt="" />{:else}<span class="short">{g.short}</span
          >{/if}
      </button>
    {/each}
    {#each ends as end, i (end)}
      <button
        type="button"
        class="mini end"
        data-nav
        aria-label={end === "add" ? "Add a game" : "Settings"}
        onclick={() => onOpen(games.length + i)}
      >
        {#if end === "add"}<IconPlus
            size={30}
            stroke={1.4}
            aria-hidden="true"
          />{:else}<IconSettings size={28} stroke={1.4} aria-hidden="true" />{/if}
      </button>
    {/each}
  </div>

  <section class="body ah-on-art" aria-label={game.name}>
    <h1>{game.name}</h1>
    {#if FACTS[game.id]}<p class="facts">{FACTS[game.id]}</p>{/if}

    <div class="actions">
      <button
        type="button"
        class="play"
        data-nav
        data-nav-default
        disabled={!model.play.action || model.play.disabled}
        aria-busy={model.play.busy || undefined}
        onclick={play}
      >
        {#if live}<IconStop size={20} aria-hidden="true" />{:else}<IconPlay
            size={20}
            aria-hidden="true"
          />{/if}
        {model.play.label}
      </button>
      <button type="button" class="more" data-nav aria-label="Game options" onclick={go("garage")}>
        <IconDots size={24} aria-hidden="true" />
      </button>
      <p class="state">{model.play.reason ?? model.stateLine}</p>
    </div>

    <div class="cards" role="group" aria-label="About this game" data-nav-group>
      <button type="button" class="card" data-nav onclick={go("profile", "overview")}>
        <span class="label">Driver</span>
        <span class="main driver">
          <Avatar name={card?.name ?? "Driver"} color={session.settings.avatar} size={40} />
          <span class="value">{card?.name ?? "No save yet"}</span>
        </span>
        <span class="sub">REP level {card?.level ?? "–"} · {card?.bank ?? "–"}</span>
      </button>
      <button type="button" class="card" data-nav onclick={go("profile", "story")}>
        <span class="label"><IconFlag3 size={15} aria-hidden="true" />Story</span>
        <span class="value">{storyLine}</span>
        <span class="sub"
          >{summary?.next && !summary.complete ? `Next: ${summary.next}` : "The prologue"}</span
        >
      </button>
      <button type="button" class="card" data-nav onclick={go("logs", "sessions")}>
        <span class="label"
          ><IconHistory size={15} aria-hidden="true" />{last?.title ?? "Last session"}</span
        >
        <span class="value">{last?.state ?? "None yet"}</span>
        <span class="sub">{last?.when ?? "Sessions and logs"}</span>
      </button>
      <button type="button" class="card" data-nav onclick={go("server")}>
        <span class="label"><IconServer2 size={15} aria-hidden="true" />Server</span>
        <span class="value">{serverState}</span>
        <span class="sub">{model.title}</span>
      </button>
      <button type="button" class="card" data-nav onclick={go("garage")}>
        <span class="label"><IconCar size={15} aria-hidden="true" />Garage</span>
        <span class="value">{car ? carName(car) : "No car yet"}</span>
        <span class="sub">{profile?.cars ? `${profile.cars.length} cars` : "Your cars"}</span>
      </button>
    </div>
  </section>
</div>

<style>
  .hub {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    /* The art stays bright at the top and darkens toward the cards. */
    background: linear-gradient(180deg, rgba(0, 0, 0, 0) 30%, rgba(0, 0, 0, 0.55));
  }
  /* The row of tiles, shrunk to small icons along the top, as the console
     does when its hub opens. */
  .strip {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 69px 0;
    height: 112px;
    animation: shrink 320ms var(--ps-ease) both;
  }
  @keyframes shrink {
    from {
      opacity: 0;
      transform: translateY(60px) scale(1.9);
      transform-origin: 69px 0;
    }
  }
  .mini {
    position: relative;
    flex: 0 0 auto;
    width: 78px;
    height: 78px;
    border-radius: 9px;
    display: grid;
    place-items: center;
    color: var(--ps-text);
    background: linear-gradient(150deg, rgba(var(--tint), 0.55), rgba(16, 16, 22, 0.95));
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4);
    opacity: 0.7;
    transition:
      width 200ms var(--ps-ease),
      height 200ms var(--ps-ease),
      opacity 160ms ease;
  }
  .mini.on {
    width: 92px;
    height: 92px;
    opacity: 1;
  }
  .mini.end {
    background: linear-gradient(rgba(74, 76, 86, 0.82), rgba(30, 31, 36, 0.86));
  }
  .mini:focus {
    opacity: 1;
  }
  .mini img {
    width: 100%;
    height: 100%;
    border-radius: inherit;
    object-fit: cover;
  }
  .short {
    font-weight: 800;
    font-size: 18px;
    letter-spacing: 0.04em;
  }
  .body {
    flex: 1 1 auto;
    min-height: 0;
    padding: 18px 69px 0;
    display: flex;
    flex-direction: column;
    animation: rise 360ms var(--ps-ease) 60ms both;
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(24px);
    }
  }
  h1 {
    margin: 0;
    font-size: 40px;
    line-height: 1.1;
    font-weight: 500;
  }
  .facts {
    margin: 8px 0 0;
    font-size: 15px;
    color: rgba(255, 255, 255, 0.78);
  }
  .actions {
    margin-top: 26px;
    display: flex;
    align-items: center;
    gap: 14px;
  }
  /* Play, as the console's: wide and translucent, white when highlighted. */
  .play {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-width: 230px;
    height: 54px;
    padding: 0 30px;
    border-radius: 12px;
    background: linear-gradient(rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.12));
    color: var(--ps-text);
    font-size: 18px;
    font-weight: 500;
    transition:
      transform 160ms var(--ps-ease),
      box-shadow 160ms var(--ps-ease);
  }
  .more {
    width: 54px;
    height: 54px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: linear-gradient(rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.12));
    color: var(--ps-text);
    transition:
      transform 160ms var(--ps-ease),
      box-shadow 160ms var(--ps-ease);
  }
  .play:focus,
  .more:focus {
    background: #fff;
    color: #111;
    text-shadow: none;
    transform: scale(1.04);
    box-shadow: 0 8px 30px rgba(255, 255, 255, 0.16);
  }
  .state {
    margin: 0 0 0 8px;
    font-size: 14px;
    color: rgba(255, 255, 255, 0.78);
  }
  .play:disabled {
    color: var(--ps-dim);
    background: rgba(255, 255, 255, 0.06);
  }
  /* The cards under Play, as the console's activity cards: no edge, a
     soft top-lit gradient. */
  .cards {
    margin-top: 34px;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 14px;
  }
  .card {
    position: relative;
    height: 132px;
    padding: 14px 16px;
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
    gap: 6px;
    text-align: left;
    color: var(--ps-text);
    text-shadow: none;
    background: linear-gradient(rgba(58, 60, 68, 0.86), rgba(28, 29, 34, 0.92));
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
    transition: transform 200ms var(--ps-ease);
  }
  .label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--ps-soft);
  }
  .value {
    font-size: 17px;
    line-height: 1.25;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .main.driver {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .sub {
    font-size: 12px;
    color: var(--ps-soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
  .card:focus {
    transform: scale(1.04);
  }
  /* The highlighted tile and card: the white ring with its travelling
     light, as on the home's row. */
  .mini:focus::after,
  .card:focus::after {
    content: "";
    position: absolute;
    inset: -6px;
    border-radius: 14px;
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
      hub-lap 4s linear infinite;
  }
  .mini:focus::after {
    inset: -5px;
    border-radius: 12px;
  }
  @keyframes hub-lap {
    to {
      --ps-angle: 360deg;
    }
  }
  .hub :global([data-nav]:focus-visible) {
    outline: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .strip,
    .body {
      animation: none;
    }
  }
</style>
