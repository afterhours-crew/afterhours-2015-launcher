<script lang="ts">
  import { untrack } from "svelte";
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import IconX from "@tabler/icons-svelte/icons/x";
  import { api, inTauri, pickFolder, preflightFromResult } from "$lib/api/tauri";
  import type { Preflight } from "$lib/api/types";
  import Button from "$lib/console/Button.svelte";
  import ColorPicker from "$lib/console/ColorPicker.svelte";
  import { highlight, navScope } from "$lib/console/focus";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import TextField from "$lib/console/TextField.svelte";
  import WindowControls from "$lib/components/WindowControls.svelte";
  import { NFS16 } from "$lib/state/games";
  import { firstRunChecks, initials, type Platform } from "$lib/state/launchbar";
  import { library } from "$lib/state/library.svelte";
  import { sampleCheck, sampleMode } from "$lib/state/preview";
  import { session } from "$lib/state/session.svelte";

  // Need for Speed's setup, full window: find the game, check its files,
  // make the driver, then the game is added and its tile takes the icon of
  // the game's own executable. The server is bundled with the launcher, so
  // there is nothing to locate besides the game. Cancel goes back home and
  // adds nothing.
  let {
    platform,
    onDone,
    onCancel,
  }: { platform: Platform; onDone: () => void; onCancel: () => void } = $props();

  const game = NFS16;
  const TITLES = ["Find your game", "Check the files", "Make your driver", "Ready to play"];
  const STEPS = TITLES.length;
  let step = $state(0);
  let gameDir = $state(session.settings.game_dir ?? "");
  let detected = $state<string[]>([]);
  let name = $state(session.settings.player_name ?? "Driver");
  let avatar = $state(session.settings.avatar ?? "style");
  let preflight = $state<Preflight | null>(null);
  let checkError = $state<string | null>(null);
  let checking = $state(false);
  let saving = $state(false);
  let saveError = $state<string | null>(null);
  let typing = $state(false);

  const colors = [
    { id: "style", label: "Pink" },
    { id: "speed", label: "Blue" },
    { id: "build", label: "Yellow" },
    { id: "crew", label: "Green" },
    { id: "outlaw", label: "Purple" },
    { id: "peach", label: "Peach" },
  ];

  // A launcher copied into the game folder uses that folder: the find step
  // is skipped and the file check runs at once. The folder is only read.
  let inFolder = $derived(session.info?.game_in_launcher_folder ?? null);
  let skippedGame = $state(false);
  $effect(() => {
    const folder = inFolder;
    if (!folder || skippedGame || step !== 0) return;
    skippedGame = true;
    untrack(() => {
      gameDir = folder;
      step = 1;
      void runCheck();
    });
  });

  $effect(() => {
    // The browser preview has no disk to look at; `?sample` finds the usual place.
    (sampleMode ? Promise.resolve(["F:\\EA Games\\Need for Speed"]) : api.detectGameDirs())
      .then((dirs) => {
        detected = dirs;
        if (!gameDir && dirs[0]) gameDir = dirs[0];
      })
      .catch(() => {});
  });

  // The found install shows as one line with Change; typing a path is for
  // when nothing was found or the player asks to.
  let found = $derived(!typing && gameDir.trim().length > 0 && detected.includes(gameDir));

  async function browseGame() {
    const chosen = await pickFolder(`Choose the ${game.name} folder`);
    if (chosen) gameDir = chosen;
    else typing = true;
  }

  async function runCheck() {
    checking = true;
    checkError = null;
    preflight = null;
    try {
      await session.save({ game_dir: gameDir || null });
      const result = sampleMode ? await sampleCheck() : await api.runCheck();
      if (result.kind === "error") checkError = result.message;
      else preflight = preflightFromResult(result);
    } catch (e) {
      checkError = String(e instanceof Error ? e.message : e);
    } finally {
      checking = false;
    }
  }

  async function next() {
    if (step === 0) {
      await session.save({ game_dir: gameDir || null });
      step = 1;
      await runCheck();
      return;
    }
    step = Math.min(STEPS - 1, step + 1);
  }

  // Saving the driver adds the game: from here its tile is on the home.
  async function finish() {
    saving = true;
    saveError = null;
    try {
      if (inTauri) {
        await session.save({ player_name: name.trim() || "Driver", avatar, first_run_done: true });
      }
      library.markAdded(game.id);
      await library.loadIcon(game.id);
      step = STEPS - 1;
    } catch (e) {
      saveError = String(e instanceof Error ? e.message : e);
    } finally {
      saving = false;
    }
  }

  let canGoBack = $derived(step > 0 && step < STEPS - 1 && !(step === 1 && inFolder !== null));

  let canNext = $derived(
    step === 0
      ? gameDir.trim().length > 0 && session.serverReady
      : step === 1
        ? preflight !== null
        : name.trim().length > 0,
  );

  let icon = $derived(library.icons[game.id] ?? null);

  // Next is disabled while the game folder is still being found, so the
  // highlight first lands on Cancel; once Next can be pressed it moves
  // there, unless it was moved on purpose since.
  let cancel: HTMLButtonElement | undefined = $state();
  $effect(() => {
    void step;
    if (!canNext || checking) return;
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active === cancel || active === document.body || active === null) {
        highlight(document.querySelector<HTMLElement>(".setup [data-nav-default]:not(:disabled)"));
      }
    });
  });

  function back() {
    if (step === STEPS - 1) onDone();
    else if (canGoBack) step = Math.max(0, step - 1);
    else onCancel();
  }

  const LEADS = [
    "",
    "Making sure the game is the supported build. Nothing is changed by this check.",
    "This is you on your own server. You can change the picture later.",
    "Its tile is on your home now. Play starts your server and the game.",
  ];
</script>

<div class="setup" style="--tint: {game.tint}" use:navScope={{ onBack: back }}>
  <!-- How far along: one thin bar across the top of the screen. -->
  <div
    class="progress"
    role="progressbar"
    aria-label="Setup progress"
    aria-valuemin={1}
    aria-valuemax={STEPS}
    aria-valuenow={step + 1}
  >
    <span style="width: {((step + 1) / STEPS) * 100}%"></span>
  </div>

  <!-- The step over the game's art, on the left. -->
  <div class="hero" data-tauri-drag-region>
    {#key step}
      <div class="intro ps-enter">
        <span class="step-n">Step {step + 1} of {STEPS}</span>
        <h1 id="step-title">{TITLES[step]}</h1>
        <p class="lead">
          {#if step === 0}
            {found
              ? `We found your ${game.name} install.`
              : `Point Afterhours at your ${game.name} install.`}
          {:else}
            {LEADS[step]}
          {/if}
        </p>
      </div>
    {/key}
    <p class="legal">
      Community preservation project. Not affiliated with Electronic Arts or Ghost Games.
    </p>
  </div>

  <!-- The step itself, in a side panel from the top of the screen to the
       bottom, its buttons at the foot. -->
  <aside class="panel ps-compact" aria-labelledby="step-title">
    <header data-tauri-drag-region>
      {#if step < STEPS - 1}
        <button
          type="button"
          bind:this={cancel}
          class="round ps-hl"
          data-nav
          aria-label="Cancel setup"
          onclick={onCancel}><IconX size={16} stroke={1.8} aria-hidden="true" /></button
        >
      {/if}
      <span class="what">Set up {game.name}</span>
      <WindowControls />
    </header>
    {#key step}
      <div class="body ps-enter">
        {#if step === 0}
          {#if found}
            <InfoRow label="Found in the Usual Place" value={gameDir} mono stack />
            <Row
              label="Change Folder"
              description="The folder with NFS16.exe. Nothing in it is changed."
              chevron
              onclick={browseGame}
            />
          {:else}
            <Row
              label="Browse for the Game Folder"
              description="The folder with NFS16.exe. A launcher copied into the game folder uses that install by itself. Nothing in it is changed."
              chevron
              onclick={browseGame}
            />
            <TextField
              label="Game Folder"
              bind:value={gameDir}
              placeholder="F:\EA Games\Need for Speed"
            />
          {/if}
          {#if session.loaded && inTauri && !session.serverReady}
            <Notice kind="warn"
              >The bundled server is missing: {session.info?.server.error ??
                "reinstall the launcher"}</Notice
            >
          {/if}
        {:else if step === 1}
          {#if inFolder}
            <InfoRow label="Using the Game in This Folder" value={inFolder} mono stack />
          {/if}
          {#if checking}
            <Notice>Checking the game files…</Notice>
            <div class="bar"><div class="fill indeterminate"></div></div>
          {:else if checkError}
            <Notice kind="warn">{checkError}</Notice>
            <Row label="Check Again" onclick={runCheck} />
          {:else if preflight}
            {#each firstRunChecks(preflight, platform) as row (row.label)}
              <InfoRow label={row.label}>
                <span class="check" class:bad={!row.ok}
                  >{row.value}
                  {#if row.ok}
                    <IconCheck size={18} stroke={2} aria-label="Passed" />
                  {:else}
                    <IconX size={18} stroke={2} aria-label="Failed" />
                  {/if}</span
                >
              </InfoRow>
            {/each}
          {/if}
        {:else if step === 2}
          <div class="picture">
            <span class="me" style="background: var(--{avatar})" aria-hidden="true"
              >{initials(name)}</span
            >
            <ColorPicker
              options={colors.map((c) => ({
                value: c.id,
                label: c.label,
                color: `var(--${c.id})`,
              }))}
              bind:value={avatar}
              label="Picture colour"
            />
          </div>
          <TextField label="Driver Name" bind:value={name} maxLength={16} />
          <p class="hint">Your server names your new driver with this the first time you play.</p>
          {#if saveError}<Notice kind="warn">{saveError}</Notice>{/if}
        {:else}
          <div class="ready">
            <span class="icon" class:has-icon={icon !== null}>
              {#if icon}<img src={icon} alt="" />{:else}<span class="short">{game.short}</span>{/if}
            </span>
            <span class="ready-text">
              <span class="ready-name">{game.name}</span>
              <span class="added">Added to your games</span>
            </span>
          </div>
        {/if}
      </div>
    {/key}
    <footer>
      {#if canGoBack}
        <Button label="Back" onclick={() => (step = Math.max(0, step - 1))} />
      {/if}
      {#if step < 2}
        <Button label="Next" wide primary disabled={!canNext || checking} onclick={next} />
      {:else if step === 2}
        <Button
          label="Add the Game"
          wide
          primary
          disabled={saving || name.trim().length === 0}
          onclick={finish}
        />
      {:else}
        <Button label="Go to Games" wide primary onclick={onDone} />
      {/if}
    </footer>
  </aside>
</div>

<style>
  .setup {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 440px;
  }
  .progress {
    position: absolute;
    z-index: 2;
    left: 0;
    right: 0;
    top: 0;
    height: 3px;
    background: rgba(255, 255, 255, 0.1);
  }
  .progress span {
    display: block;
    height: 100%;
    background: #f2f2f3;
    transition: width 420ms var(--ps-ease);
  }
  .hero {
    position: relative;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 48px 64px 24px 72px;
  }
  .intro {
    max-width: 520px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .step-n {
    font-size: 13px;
    letter-spacing: 0.04em;
    color: var(--ps-soft);
  }
  h1 {
    margin: 0;
    font-size: 44px;
    line-height: 1.05;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .lead {
    margin: 0;
    font-size: 17px;
    line-height: 1.5;
    color: var(--ps-text);
  }
  .legal {
    position: absolute;
    left: 72px;
    bottom: 22px;
    margin: 0;
    font-size: 11px;
    color: var(--ps-dim);
  }
  /* The console's side panel: dark, from the top of the screen to the
     bottom, a shade lighter towards its foot. */
  .panel {
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: linear-gradient(rgba(22, 25, 30, 0.94), rgba(35, 39, 42, 0.94));
    box-shadow: -18px 0 48px rgba(0, 0, 0, 0.35);
    animation: ps-panel-in 360ms var(--ps-ease);
  }
  @keyframes ps-panel-in {
    from {
      opacity: 0;
      transform: translateX(40px);
    }
  }
  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 10px 12px 20px;
    border-bottom: 1px solid var(--ps-line);
  }
  .what {
    flex: 1 1 auto;
    min-width: 0;
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .round {
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ps-text);
    background: rgba(255, 255, 255, 0.08);
  }
  .body {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    padding: 14px 6px 14px;
  }
  .bar {
    height: 6px;
    border-radius: var(--radius-pill);
    background: var(--graphite-raised);
    overflow: hidden;
  }
  .fill {
    height: 100%;
    border-radius: var(--radius-pill);
    background: var(--ink);
  }
  .fill.indeterminate {
    width: 35%;
    animation: slide 1.2s var(--ease-out) infinite;
  }
  @keyframes slide {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(300%);
    }
  }
  .picture {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 4px 14px 0;
  }
  .picture :global(.picker) {
    align-self: stretch;
    margin: 0 -18px;
  }
  .me {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--on-ink);
    font-weight: 700;
    font-size: 24px;
  }
  .ready {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 10px 14px;
  }
  /* The new game's tile, ringed white as a selected tile on the home. */
  .icon {
    flex: 0 0 auto;
    width: 112px;
    height: 112px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    outline: 2px solid rgba(255, 255, 255, 0.9);
    outline-offset: 4px;
    background: linear-gradient(150deg, rgba(var(--tint), 0.7), rgba(16, 16, 22, 0.95));
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
    animation: arrive 420ms var(--ps-spring);
  }
  .icon.has-icon {
    background: #000;
  }
  .icon.has-icon {
    overflow: hidden;
  }
  .icon img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .short {
    font-weight: 800;
    font-size: 32px;
    letter-spacing: 0.04em;
  }
  @keyframes arrive {
    from {
      transform: scale(0.85);
      opacity: 0;
    }
  }
  .ready-text {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .added {
    font-size: 13px;
    color: var(--ps-soft);
  }
  .ready-name {
    font-size: 20px;
    font-weight: 600;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--ps-soft);
    font-size: 15px;
  }
  .check :global(svg) {
    color: #7bd88f;
  }
  .check.bad,
  .check.bad :global(svg) {
    color: #ff8a7a;
  }
  .hint {
    margin: 6px 18px 0;
    font-size: 13px;
    color: var(--ps-dim);
  }
  /* The forward button on top, Back under it. */
  footer {
    display: flex;
    flex-direction: column-reverse;
    gap: 8px;
    padding: 14px 20px 22px;
    border-top: 1px solid var(--ps-line);
  }
  footer :global(button) {
    width: 100%;
  }
  @media (prefers-reduced-motion: reduce) {
    .fill.indeterminate,
    .icon {
      animation: none;
    }
  }
</style>
