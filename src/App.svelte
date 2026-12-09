<script lang="ts">
  import { untrack } from "svelte";
  import { inTauri } from "$lib/api/tauri";
  import Backdrop from "$lib/components/Backdrop.svelte";
  import ClosePrompt from "$lib/components/ClosePrompt.svelte";
  import Header from "$lib/components/Header.svelte";
  import HeaderPlay from "$lib/components/HeaderPlay.svelte";
  import LaunchBar from "$lib/components/LaunchBar.svelte";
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
  import { driverName, headerLine } from "$lib/state/profile";
  import { current, records } from "$lib/state/records.svelte";
  import { router } from "$lib/state/router.svelte";
  import { LAUNCHER_VIEWS } from "$lib/state/routes";
  import { entryAddress, inUseEntry } from "$lib/state/serverpicker";
  import { servers } from "$lib/state/servers.svelte";
  import { session } from "$lib/state/session.svelte";
  import { updater } from "$lib/state/updater.svelte";
  import { serverChangeNotice } from "$lib/state/updates";
  import AddGame from "$lib/views/AddGame.svelte";
  import Garage from "$lib/views/Garage.svelte";
  import Home from "$lib/views/Home.svelte";
  import Logs from "$lib/views/Logs.svelte";
  import MapView from "$lib/views/Map.svelte";
  import Profile from "$lib/views/Profile.svelte";
  import Server from "$lib/views/Server.svelte";
  import Settings from "$lib/views/Settings.svelte";
  import Setup from "$lib/views/Setup.svelte";
  import World from "$lib/views/World.svelte";

  const platform = detectPlatform(navigator.userAgent);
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

  let profile = $derived(current(records.profile));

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
  let wanted = $derived(router.route.view);
  let view = $derived(
    LAUNCHER_VIEWS.has(wanted) || games.length > 0 || !session.loaded ? wanted : "home",
  );
  // Home, Add, Setup and Settings belong to the launcher; every other view is
  // a tab of the added game's hub.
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

<div class="window">
  {#if view === "home"}
    <Backdrop side art={selected?.art ?? null} tint={selected?.tint ?? "169,130,255"} />
  {:else if setup || view === "add"}
    <Backdrop radial tint={NFS16.tint} />
  {:else}
    <Backdrop dim={view !== "garage"} />
  {/if}
  {#if setup}
    <!-- The setup draws its own bar: Cancel, its steps and the window buttons. -->
  {:else if launcherView}
    <TopBar
      {view}
      onNavigate={(v) => router.go(v)}
      driverName={driverName(profile) ?? session.settings.player_name ?? "Driver"}
      avatar={session.settings.avatar}
      online={isLive(session.status?.state)}
      updateReady={updater.canInstall}
    >
      {#snippet play()}
        {#if view === "settings" && games.length > 0}<HeaderPlay pill={model.pill} {onPlay} />{/if}
      {/snippet}
    </TopBar>
  {:else}
    <Header
      {view}
      onNavigate={(v) => router.go(v)}
      driverName={driverName(profile) ?? session.settings.player_name ?? "Driver"}
      subline={headerLine(profile)}
      avatar={session.settings.avatar}
      online={isLive(session.status?.state)}
      game={NFS16.name}
    >
      {#snippet play()}
        {#if view !== "garage"}<HeaderPlay
            pill={model.pill}
            {onPlay}
            caption={view !== "server"}
          />{/if}
      {/snippet}
    </Header>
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

  {#if setup}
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
  {:else}
    <!-- Changing view: the old one fades out, the new one rises 8px as its
         panels fade in (Stage, staggerIn). -->
    <Stage key={view} rise={8}>
      {#if view === "home"}
        <Home {games} {model} {onPlay} />
      {:else if view === "add"}
        <AddGame />
      {:else if view === "garage"}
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
        <Settings />
      {/if}
    </Stage>
    <!-- The full launch bar sits on the Garage home's floor only; every other
         view runs to the window's edge and has the compact Play in the header. -->
    {#if view === "garage"}<LaunchBar {model} {onPlay} />{/if}
  {/if}
</div>

<style>
  .window {
    position: relative;
    height: 100%;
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
