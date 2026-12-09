<script lang="ts">
  import { untrack } from "svelte";
  import { inTauri } from "$lib/api/tauri";
  import Backdrop from "$lib/components/Backdrop.svelte";
  import ConsoleBackdrop from "$lib/console/ConsoleBackdrop.svelte";
  import ClosePrompt from "$lib/components/ClosePrompt.svelte";
  import GamePage from "$lib/components/GamePage.svelte";
  import HeaderPlay from "$lib/components/HeaderPlay.svelte";
  import HintBar from "$lib/components/HintBar.svelte";
  import LauncherTabs from "$lib/components/LauncherTabs.svelte";
  import PillButton from "$lib/components/PillButton.svelte";
  import Stage from "$lib/components/Stage.svelte";
  import TopBar from "$lib/components/TopBar.svelte";
  import { toastIn } from "$lib/motion";
  import UpdateBanner from "$lib/components/UpdateBanner.svelte";
  import { hasCapability } from "$lib/state/capabilities";
  import { NFS16, addedGames, gameState } from "$lib/state/games";
  import { detectPlatform, isLive, launchBarModel, type PlayAction } from "$lib/state/launchbar";
  import { sampleMode } from "$lib/state/preview";
  import { library } from "$lib/state/library.svelte";
  import { preparationLine } from "$lib/state/preparation";
  import { records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { LAUNCHER_VIEWS } from "$lib/state/routes";
  import { entryAddress, inUseEntry } from "$lib/state/serverpicker";
  import { servers } from "$lib/state/servers.svelte";
  import { session } from "$lib/state/session.svelte";
  import { updater } from "$lib/state/updater.svelte";
  import { serverChangeNotice } from "$lib/state/updates";
  import AddGame from "$lib/views/AddGame.svelte";
  import Garage from "$lib/views/Garage.svelte";
  import GameFiles from "$lib/views/GameFiles.svelte";
  import Home from "$lib/views/Home.svelte";
  import Kit from "$lib/views/Kit.svelte";
  import Logs from "$lib/views/Logs.svelte";
  import MapView from "$lib/views/Map.svelte";
  import Profile from "$lib/views/Profile.svelte";
  import Server from "$lib/views/Server.svelte";
  import Settings from "$lib/views/Settings.svelte";
  import Setup from "$lib/views/Setup.svelte";
  import World from "$lib/views/World.svelte";

  const platform = detectPlatform(navigator.userAgent);

  // The console design is drawn at 1280 × 720 and, like a television
  // interface, scales with the window: everything keeps its place and size
  // relative to the screen. The scale fits the width, or the height when the
  // window is wider than 16:9; a taller window gets more room at the bottom.
  const DESIGN = { width: 1280, height: 720 };
  let innerWidth = $state(typeof window === "undefined" ? DESIGN.width : window.innerWidth);
  let innerHeight = $state(typeof window === "undefined" ? DESIGN.height : window.innerHeight);
  let scale = $derived(Math.min(innerWidth / DESIGN.width, innerHeight / DESIGN.height) || 1);
  // A window taller than 16:9 keeps the top row and the key hints on its
  // edges and centres the middle of the design (tab row, tiles, name,
  // numbers) as one block: half the extra height goes above it.
  let lift = $derived(Math.max(0, innerHeight / scale - DESIGN.height) / 2);
  let noticeDismissed = $state(false);

  $effect(() => {
    untrack(() => void servers.load());
    void session.load().then(() => {
      updater.start();
      // The header and the Garage show the active save's REP and bank.
      void records.loadProfile();
    });
  });

  // The launch bar names the server picked on Server.
  let inUse = $derived(inUseEntry(servers.list));

  // A session that ends has changed the save and the session list.
  let wasRunning = false;
  $effect(() => {
    const running = session.running || isLive(session.status?.state);
    if (wasRunning && !running) untrack(() => void records.refreshAfterSession());
    wasRunning = running;
  });

  // The launcher starts with no games: the home shows Add until a game's
  // setup has finished. A game's tabs open only for an added game.
  let games = $derived(
    addedGames(library.added).map((game) => ({
      ...game,
      state: gameState({
        gameChosen: session.settings.game_dir !== null || !inTauri,
        updating: updater.holdsPlay,
      }),
    })),
  );
  let selected = $derived(games[library.picked] ?? null);
  // The game whose page is open: the selected one, else the first added.
  let pageGame = $derived(selected ?? games[0] ?? null);
  let wanted = $derived(router.route.view);
  let view = $derived(
    LAUNCHER_VIEWS.has(wanted) || games.length > 0 || !session.loaded ? wanted : "home",
  );
  // Home, Add, Setup and Settings belong to the launcher; every other view is
  // a section of an added game's page.
  let launcherView = $derived(LAUNCHER_VIEWS.has(view));
  let setup = $derived(view === "setup");

  // An added game shows its executable's own icon on its tile.
  $effect(() => {
    for (const game of games) {
      if (!library.icons[game.id]) untrack(() => void library.loadIcon(game.id));
    }
  });

  let notice = $derived(
    session.serverTag && !noticeDismissed
      ? serverChangeNotice(session.settings.last_server_tag, session.serverTag)
      : null,
  );

  let model = $derived(
    launchBarModel({
      platform,
      serverReady: session.serverReady || !inTauri,
      updating: updater.holdsPlay,
      gameChosen: session.settings.game_dir !== null || !inTauri,
      status: session.status,
      // Restart with game holds Play between stopping and starting again.
      running: session.running || session.restarting,
      canPlay: hasCapability(session.info?.server, "play"),
      preparation:
        session.running && !session.adopted && !inUse ? preparationLine(session.console) : null,
      server: inUse ? { name: inUse.name, address: entryAddress(inUse) } : null,
    }),
  );

  // Enter on the home's selected tile: Play the game, or open Add.
  function onEnter(index: number) {
    if (index >= games.length) router.go("add");
    else if (model.play.action && !model.play.disabled) onPlay(model.play.action);
  }

  function play() {
    if (model.play.action && !model.play.disabled) onPlay(model.play.action);
  }

  // The keys each screen answers to, along the bottom, as the console design
  // shows its buttons. Those with an action are buttons for the mouse too.
  let hints = $derived(
    view === "home"
      ? selected
        ? [
            { key: "Enter", label: model.play.label, action: play },
            { key: "O", label: "Options", action: () => router.go("garage") },
            { key: "Q E", label: "Sections" },
          ]
        : [
            { key: "Enter", label: "Add a game", action: () => router.go("add") },
            { key: "Q E", label: "Sections" },
          ]
      : launcherView
        ? [{ key: "Q E", label: "Sections" }]
        : [
            { key: "Enter", label: "Select" },
            { key: "Esc", label: "Back", action: () => router.go("home") },
            { key: "P", label: model.play.label, action: play },
          ],
  );

  function onPlay(action: PlayAction) {
    switch (action) {
      case "stop":
        void session.stop();
        break;
      case "play":
        void session.play();
        break;
      case "restart":
        void session.restartWithGame();
        break;
      default:
        void session.start(action);
    }
  }
</script>

<svelte:window bind:innerWidth bind:innerHeight />

<div
  class="window"
  style:zoom={scale}
  style:width="{innerWidth / scale}px"
  style:height="{innerHeight / scale}px"
  style:--centre="{lift}px"
>
  {#if view === "kit"}
    <!-- The component kit draws its own console settings background. -->
    <span></span>
  {:else if view === "home"}
    <!-- The abstract animation loops behind the home; a selected game's art
         fades in over it. -->
    <Backdrop side ambient art={selected?.art ?? null} tint={selected?.tint ?? null} />
  {:else if setup || view === "add"}
    <Backdrop radial tint={NFS16.tint} />
  {:else if view === "settings"}
    <!-- Settings sits on the console's settings background. -->
    <ConsoleBackdrop />
  {:else if launcherView}
    <Backdrop dim />
  {:else}
    <!-- A game's page: its art in a band across the top, slate below. -->
    <Backdrop band art={pageGame?.art ?? null} />
  {/if}
  {#if !setup && view !== "kit"}
    <TopBar
      {view}
      onNavigate={(v, section) => router.go(v, section)}
      updateReady={updater.canInstall}
    >
      {#snippet play()}
        {#if view === "settings" && games.length > 0}<HeaderPlay pill={model.pill} {onPlay} />{/if}
      {/snippet}
    </TopBar>
  {/if}

  {#if !inTauri}
    <p class="banner" in:toastIn>
      {#if sampleMode}
        Sample data · browser preview only. Nothing here comes from a real save or session.
      {:else}
        Browser preview: the desktop window is needed to run anything. Use <code
          >pnpm tauri dev</code
        >. Add <code>?sample</code> to the address to look at the screens with made-up records.
      {/if}
    </p>
  {/if}
  {#if session.error}
    <p class="banner warn" in:toastIn>{session.error}</p>
  {/if}
  {#if session.closeBlocked}
    <div class="banner warn row" in:toastIn>
      <span
        >A session is running. Stop it before closing the launcher: closing now would end your game.</span
      >
      <PillButton variant="text" onclick={() => (session.closeBlocked = false)}>OK</PillButton>
    </div>
  {/if}
  {#if session.closing}
    <p class="banner" role="status" in:toastIn>
      Stopping your server before the launcher closes. This takes a few seconds.
    </p>
  {/if}
  {#if session.switching && view !== "server"}
    <p class="banner" role="status" in:toastIn>{session.switching}</p>
  {/if}
  {#if session.closeAsk}<div class="prompt-layer"><ClosePrompt /></div>{/if}
  {#if !setup && notice}
    <div class="banner row" in:toastIn>
      <span>{notice}</span>
      <PillButton variant="text" onclick={() => (noticeDismissed = true)}>OK</PillButton>
    </div>
  {/if}
  {#if !setup && updater.bannerVisible}
    <div in:toastIn><UpdateBanner /></div>
  {/if}

  {#if view === "kit"}
    <Kit />
  {:else if setup}
    <Setup
      {platform}
      onDone={() => {
        library.picked = Math.max(
          0,
          games.findIndex((g) => g.id === NFS16.id),
        );
        router.go("home");
      }}
      onCancel={() => router.go(games.length > 0 ? "home" : "add")}
    />
    <p class="legal">
      Community preservation project. Not affiliated with Electronic Arts or Ghost Games.
    </p>
  {:else if launcherView}
    <LauncherTabs {view} onNavigate={(v) => router.go(v)} />
    <!-- Changing view: the old one fades out, the new one rises 8px as its
         panels fade in (Stage, staggerIn). -->
    <Stage key={view} rise={8}>
      {#if view === "home"}
        <Home {games} {model} {onEnter} />
      {:else if view === "add"}
        <AddGame />
      {:else}
        <Settings />
      {/if}
    </Stage>
    <HintBar {hints} />
  {:else if pageGame}
    <GamePage
      game={pageGame}
      icon={library.icons[pageGame.id] ?? null}
      {view}
      {model}
      {onPlay}
      onNavigate={(v) => router.go(v)}
    >
      <Stage key={view} rise={8}>
        {#if view === "garage"}
          <Garage />
        {:else if view === "profile"}
          <Profile />
        {:else if view === "world"}
          <World />
        {:else if view === "map"}
          <MapView />
        {:else if view === "server"}
          <Server />
        {:else if view === "logs"}
          <Logs />
        {:else}
          <GameFiles />
        {/if}
      </Stage>
    </GamePage>
    <HintBar {hints} />
  {/if}
</div>

<style>
  .window {
    position: relative;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  /* The backdrop is the first child and stays absolute; everything after
     it stacks above the art. */
  .window > :global(:not(:first-child)) {
    position: relative;
    z-index: 1;
  }
  /* The close prompt covers the window instead of taking a place in it. */
  .window > .prompt-layer {
    position: fixed;
    inset: 0;
    z-index: 20;
  }
  .banner {
    margin: 12px var(--space-6) 0;
    padding: 10px 16px;
    border-radius: var(--radius-row);
    background: var(--graphite);
    border: 1px solid var(--graphite-edge);
    color: var(--ink-soft);
    font-size: 14px;
  }
  .banner.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 4px 6px 4px 14px;
  }
  .banner.warn {
    background: var(--warn-soft);
    border-color: var(--warn-edge);
    color: var(--warn-ink);
  }
  code {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 14px;
  }
  .legal {
    margin: 0;
    padding: 0 var(--space-6) 18px;
    text-align: center;
    font-size: 14px;
    color: var(--ink-soft);
  }
</style>
