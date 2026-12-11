<script lang="ts">
  import { untrack } from "svelte";
  import { inTauri } from "$lib/api/tauri";
  import Backdrop from "$lib/components/Backdrop.svelte";
  import ConsoleBackdrop from "$lib/console/ConsoleBackdrop.svelte";
  import ArtWash from "$lib/components/ArtWash.svelte";
  import { COVERS } from "$lib/state/covers";
  import { addPage } from "$lib/views/add/page.svelte";
  import ClosePrompt from "$lib/components/ClosePrompt.svelte";
  import GamePage from "$lib/components/GamePage.svelte";
  import HintBar from "$lib/components/HintBar.svelte";
  import Stage from "$lib/components/Stage.svelte";
  import TopBar from "$lib/components/TopBar.svelte";
  import UpdateBanner from "$lib/components/UpdateBanner.svelte";
  import Button from "$lib/console/Button.svelte";
  import Notification from "$lib/console/Notification.svelte";
  import { startPad } from "$lib/console/input.svelte";
  import { hasCapability } from "$lib/state/capabilities";
  import { NFS16, addedGames, gameState, railEnds } from "$lib/state/games";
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
  import Mods from "$lib/views/Mods.svelte";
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

  // A controller drives the window as the keys do, from the start.
  $effect(() => startPad());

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

  // The home's row ends with Add (while a supported game is still to be
  // added) and Settings: the launcher's own pages, in place of a tab row.
  let ends = $derived(railEnds(games.length));
  let homeEnd = $derived(
    view === "home" && !selected ? (ends[library.picked - games.length] ?? null) : null,
  );

  // The console background shows everywhere but on a game's tile of the
  // home (its art and animation) and the component kit (its own copy). On
  // the home's Add and Settings tiles it fades in, full, as on their pages.
  let consoleShown = $derived(
    view !== "kit" && !(view === "home" && games.length > 0 && homeEnd === null),
  );

  // Cross on one of the home's tiles: the game's hub, Add or Settings.
  function onOpen(index: number) {
    library.picked = index;
    if (index < games.length) library.hub = true;
    else router.go(ends[index - games.length] === "add" ? "add" : "settings");
  }

  function play() {
    if (model.play.action && !model.play.disabled) onPlay(model.play.action);
  }

  // The keys each screen answers to, along the bottom, as the console design
  // shows its buttons. Those with an action are buttons for the mouse too.
  let hints = $derived(
    view === "home"
      ? selected && library.hub
        ? [
            { key: "Enter", label: "Select" },
            { key: "Esc", label: "Back", action: () => (library.hub = false) },
            { key: "O", label: "Options", action: () => router.go("garage") },
          ]
        : selected
          ? [
              { key: "Enter", label: "Open", action: () => onOpen(library.picked) },
              { key: "O", label: "Options", action: () => router.go("garage") },
            ]
          : [
              {
                key: "Enter",
                label: homeEnd === "settings" ? "Settings" : "Add a game",
                action: () => onOpen(library.picked),
              },
            ]
      : launcherView
        ? [{ key: "Esc", label: "Back", action: () => router.go("home") }]
        : [
            { key: "Enter", label: "Select" },
            { key: "Esc", label: "Back", action: () => router.go("home") },
            { key: "P", label: model.play.label, action: play },
            // Driver and Logs have tabs across the top: the shoulders switch them.
            ...(view === "profile" || view === "logs" ? [{ key: "Q E", label: "Tabs" }] : []),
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
  <!-- The window's background, one layer for every screen. The console's
       moving settings background stays the same instance from screen to
       screen, so its light and particles never start over; screens only
       fade it in or out, or lay a game's art under or over it. -->
  <div class="layers">
    {#if view === "home" && games.length > 0}
      <!-- The abstract animation loops behind the home; a selected game's
           art fades in over it. -->
      <Backdrop
        side
        ambient
        art={selected?.art ?? null}
        tint={selected?.tint ?? null}
        hub={library.hub && selected !== null}
      />
    {:else if pageGame && !launcherView}
      <!-- A game's page: its art under the settings background, which is
           faded so the art shows through. -->
      <Backdrop art={pageGame.art ?? null} />
    {/if}
    <div class="console" class:shown={consoleShown}>
      <ConsoleBackdrop over={!launcherView && homeEnd === null} />
    </div>
    {#if setup}
      <ArtWash src={COVERS[NFS16.id]!} />
    {:else if view === "add" && addPage.game && COVERS[addPage.game]}
      <ArtWash src={COVERS[addPage.game]!} />
    {/if}
  </div>
  {#if !setup && view !== "kit"}
    <TopBar
      onNavigate={(v, section) => router.go(v, section)}
      updateReady={updater.canInstall}
      bare={!launcherView}
    />
  {/if}

  {#if !inTauri}
    <!-- Browser preview only: a small note in the corner. -->
    <p class="preview" role="note">
      {#if sampleMode}
        Sample data · browser preview
      {:else}
        Browser preview · run <code>pnpm tauri dev</code> for the window, or add
        <code>?sample</code>
      {/if}
    </p>
  {/if}
  {#if session.closeAsk}<div class="prompt-layer"><ClosePrompt /></div>{/if}
  <!-- What the launcher has to say, as console notifications at the top
       right, newest on top. -->
  <div class="ps-notifications" aria-live="polite">
    {#if !setup && updater.bannerVisible}<UpdateBanner />{/if}
    {#if session.closeBlocked}
      <Notification title="A session is running" kind="warn">
        Stop it before closing the launcher: closing now would end your game.
        {#snippet actions()}
          <Button label="OK" small onclick={() => (session.closeBlocked = false)} />
        {/snippet}
      </Notification>
    {/if}
    {#if session.refusal}
      {@const refusal = session.refusal}
      <!-- Why the session or Play did not start, in plain words, with what
           to do; the program's own line stays in the log (refusals.ts). -->
      <Notification title={refusal.title} kind="warn">
        {refusal.text}
        {#snippet actions()}
          {#if refusal.retry && model.play.action && !model.play.disabled}
            <Button
              label="Try Again"
              small
              onclick={() => {
                session.refusal = null;
                onPlay(model.play.action!);
              }}
            />
          {/if}
          <Button
            label="Show Log"
            small
            onclick={() => {
              session.refusal = null;
              router.go("logs", "sessions");
            }}
          />
          <Button label="OK" small onclick={() => (session.refusal = null)} />
        {/snippet}
      </Notification>
    {/if}
    {#if session.error}
      <Notification title="Something went wrong" kind="warn">{session.error}</Notification>
    {/if}
    {#if session.closing}
      <Notification title="Closing" kind="busy">
        Stopping your server before the launcher closes. This takes a few seconds.
      </Notification>
    {/if}
    {#if session.switching && view !== "server"}
      <Notification title="Switching servers" kind="busy">{session.switching}</Notification>
    {/if}
    {#if !setup && notice}
      <Notification title="Server updated">
        {notice}
        {#snippet actions()}
          <Button label="OK" small onclick={() => (noticeDismissed = true)} />
        {/snippet}
      </Notification>
    {/if}
  </div>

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
  {:else if launcherView}
    <!-- Changing view: the old one fades out, the new one rises 8px as its
         panels fade in (Stage, staggerIn). -->
    <Stage key={view} rise={8}>
      {#if view === "home"}
        <Home {games} {ends} {model} {onOpen} {onPlay} />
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
        {:else if view === "mods"}
          <Mods />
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
    /* Clip, not hidden: moving the highlight scrolls the nearest scroll
       box into view, and the window itself must never be one. */
    overflow: clip;
  }
  /* The backdrop is the first child and stays absolute; everything after
     it stacks above the art. */
  .window > :global(:not(:first-child)) {
    position: relative;
    z-index: 1;
  }
  /* The top row and the hints keep their height; only the page between
     them gives way when its content is taller. */
  .window > :global(header),
  .window > :global(nav),
  .window > :global(footer) {
    flex-shrink: 0;
  }
  .layers {
    position: absolute;
    inset: 0;
  }
  .console {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 420ms ease;
  }
  .console.shown {
    opacity: 1;
  }
  /* Layers over the page keep their own place. */
  .window > .preview,
  .window > .ps-notifications {
    position: absolute;
    z-index: 30;
  }
  /* The close prompt covers the window instead of taking a place in it. */
  .window > .prompt-layer {
    position: fixed;
    inset: 0;
    z-index: 20;
  }
  .preview {
    position: absolute;
    z-index: 30;
    right: 16px;
    bottom: 12px;
    margin: 0;
    padding: 5px 10px;
    border-radius: var(--ps-radius);
    background: rgba(0, 0, 0, 0.45);
    color: var(--ps-soft);
    font-size: 11px;
    pointer-events: none;
  }
  code {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 14px;
  }
</style>
