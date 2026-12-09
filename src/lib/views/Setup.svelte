<script lang="ts">
  import { untrack } from "svelte";
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import IconX from "@tabler/icons-svelte/icons/x";
  import { staggerIn } from "$lib/motion";
  import { api, inTauri, pickFolder, preflightFromResult } from "$lib/api/tauri";
  import type { Preflight } from "$lib/api/types";
  import Field from "$lib/components/Field.svelte";
  import InfoButton from "$lib/components/InfoButton.svelte";
  import Note from "$lib/components/Note.svelte";
  import PillButton from "$lib/components/PillButton.svelte";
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

  const LEADS = [
    "",
    "Making sure the game is the supported build. Nothing is changed by this check.",
    "This is you on your own server. You can change the picture later.",
    "Its tile is on your home now. Play starts your server and the game.",
  ];
</script>

<div class="setup" style="--tint: {game.tint}">
  <header data-tauri-drag-region>
    {#if step < STEPS - 1}
      <button
        type="button"
        class="round"
        aria-label="Cancel setup"
        title="Cancel setup"
        onclick={onCancel}><IconX size={18} stroke={1.8} aria-hidden="true" /></button
      >
    {/if}
    <span class="what">Set up {game.name}</span>
    <span class="count t-caption">Step {step + 1} of {STEPS}</span>
    <WindowControls />
  </header>

  <div class="progress" aria-hidden="true">
    {#each TITLES as title, i (title)}
      <span class:on={i <= step}></span>
    {/each}
  </div>

  {#key step}
    <main use:staggerIn>
      <section class="intro" data-enter>
        <span class="step-n">{step + 1}</span>
        <span class="title-row">
          <h1 id="step-title">{TITLES[step]}</h1>
          {#if step === 0}
            <InfoButton
              label="About the game folder"
              text="The folder with NFS16.exe. A launcher copied into the game folder uses that install by itself. Nothing in it is changed."
            />
          {/if}
        </span>
        <p class="lead">
          {#if step === 0}
            {found
              ? `We found your ${game.name} install.`
              : `Point Afterhours at your ${game.name} install.`}
          {:else}
            {LEADS[step]}
          {/if}
        </p>
      </section>

      <section class="panel" aria-labelledby="step-title" data-enter>
        {#if step === 0}
          {#if found}
            <div class="found">
              <IconCheck size={22} stroke={1.8} aria-hidden="true" class="ok" />
              <span class="grow">
                <span class="t-body-strong path">{gameDir}</span>
                <span class="t-caption">Found in the usual place</span>
              </span>
              <PillButton variant="text" onclick={browseGame}>Change</PillButton>
            </div>
          {:else}
            <Field
              id="game"
              label="Game folder"
              bind:value={gameDir}
              placeholder="F:\EA Games\Need for Speed"
            >
              {#snippet trailing()}<PillButton onclick={browseGame}>Browse</PillButton>{/snippet}
            </Field>
          {/if}
          {#if session.loaded && inTauri && !session.serverReady}
            <Note kind="warn"
              >The bundled server is missing: {session.info?.server.error ??
                "reinstall the launcher"}</Note
            >
          {/if}
        {:else if step === 1}
          {#if inFolder}
            <div class="found">
              <IconCheck size={22} stroke={1.8} aria-hidden="true" class="ok" />
              <span class="grow">
                <span class="t-body-strong path">{inFolder}</span>
                <span class="t-caption">Using the game in this folder</span>
              </span>
            </div>
          {/if}
          {#if checking}
            <p class="t-caption">Checking the game files…</p>
            <div class="bar"><div class="fill indeterminate"></div></div>
          {:else if checkError}
            <Note kind="warn">{checkError}</Note>
            <div><PillButton onclick={runCheck}>Check again</PillButton></div>
          {:else if preflight}
            <div class="rows">
              {#each firstRunChecks(preflight, platform) as row (row.label)}
                <div class="list-row">
                  {#if row.ok}
                    <IconCheck size={18} stroke={1.8} aria-hidden="true" class="ok" />
                  {:else}
                    <IconX size={18} stroke={1.8} aria-hidden="true" class="bad" />
                  {/if}
                  <span class="grow">{row.label}</span>
                  <span class="t-data value">{row.value}</span>
                </div>
              {/each}
            </div>
          {/if}
        {:else if step === 2}
          <div class="picture">
            <span class="me" style="background: var(--{avatar})" aria-hidden="true"
              >{initials(name)}</span
            >
            <div role="radiogroup" aria-label="Picture colour" class="swatches">
              {#each colors as color (color.id)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={avatar === color.id}
                  aria-label={color.label}
                  class="swatch"
                  style="background: var(--{color.id})"
                  onclick={() => (avatar = color.id)}
                ></button>
              {/each}
            </div>
          </div>
          <Field
            id="name"
            label="Driver name"
            bind:value={name}
            maxlength={16}
            hint="Your server names your new driver with this the first time you play."
          />
          {#if saveError}<Note kind="warn">{saveError}</Note>{/if}
        {:else}
          <div class="ready">
            <span class="icon" class:has-icon={icon !== null}>
              {#if icon}<img src={icon} alt="" />{:else}<span class="short">{game.short}</span>{/if}
            </span>
            <span class="ready-text">
              <span class="ready-name">{game.name}</span>
              <span class="t-caption">Added to your games</span>
            </span>
          </div>
        {/if}
      </section>
    </main>
  {/key}

  <footer>
    {#if canGoBack}
      <button type="button" class="ghost" onclick={() => (step = Math.max(0, step - 1))}
        >Back</button
      >
    {/if}
    {#if step < 2}
      <button type="button" class="next" disabled={!canNext || checking} onclick={next}>Next</button
      >
    {:else if step === 2}
      <button
        type="button"
        class="next accent"
        disabled={saving || name.trim().length === 0}
        onclick={finish}>Add the game</button
      >
    {:else}
      <button type="button" class="next accent" onclick={onDone}>Go to games</button>
    {/if}
  </footer>
</div>

<style>
  .setup {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  header {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: var(--header-top) var(--space-6) 0;
  }
  .what {
    font-size: 17px;
    font-weight: 700;
  }
  .count {
    margin-left: auto;
  }
  .round {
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
  .round:hover {
    background: var(--hover);
  }
  .progress {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    padding: 18px var(--space-6) 0;
  }
  .progress span {
    height: 4px;
    border-radius: var(--radius-pill);
    background: rgba(255, 255, 255, 0.14);
    transition: background 300ms ease-out;
  }
  .progress span.on {
    background: var(--ink);
  }
  main {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 40px 64px;
    padding: 24px 72px;
  }
  .intro {
    flex: 1 1 340px;
    max-width: 460px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .step-n {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: rgba(var(--tint), 0.3);
    border: 1px solid rgba(var(--tint), 0.7);
    font-weight: 800;
    font-size: 18px;
  }
  .title-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h1 {
    margin: 0;
    font-size: 48px;
    line-height: 1.05;
    font-weight: 800;
    letter-spacing: -0.01em;
  }
  .lead {
    margin: 0;
    font-size: 18px;
    line-height: 1.5;
    color: var(--ink);
  }
  .panel {
    flex: 1 1 420px;
    max-width: 560px;
    box-sizing: border-box;
    padding: 28px;
    border-radius: 22px;
    background: rgba(29, 30, 33, 0.9);
    border: 1px solid rgba(255, 255, 255, 0.08);
    box-shadow: var(--shadow-float);
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .found {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 16px;
    border-radius: 14px;
    background: var(--graphite-raised);
  }
  .grow {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .path {
    overflow-wrap: anywhere;
  }
  .panel :global(.ok) {
    flex: 0 0 auto;
    color: var(--crew);
  }
  .panel :global(.bad) {
    flex: 0 0 auto;
    color: var(--build);
  }
  .value {
    text-align: right;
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
    flex-wrap: wrap;
    align-items: center;
    gap: 24px;
  }
  .me {
    width: 88px;
    height: 88px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--on-ink);
    font-weight: 700;
    font-size: 30px;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .swatch {
    width: 44px;
    height: 44px;
    border-radius: 50%;
  }
  .swatch[aria-checked="true"] {
    box-shadow:
      0 0 0 3px var(--graphite),
      0 0 0 5px var(--ink);
  }
  .ready {
    display: flex;
    align-items: center;
    gap: 22px;
  }
  .icon {
    flex: 0 0 auto;
    width: 132px;
    height: 132px;
    border-radius: 26px;
    display: grid;
    place-items: center;
    border: 2px solid var(--ink);
    background: linear-gradient(150deg, rgba(var(--tint), 0.7), rgba(16, 16, 22, 0.95));
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
    animation: arrive 420ms var(--ease-out);
  }
  .icon.has-icon {
    background: var(--graphite-raised);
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
  .ready-name {
    font-size: 22px;
    font-weight: 800;
  }
  footer {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
    padding: 0 72px 32px;
  }
  .ghost {
    height: var(--play-height);
    padding: 0 24px;
    border-radius: var(--radius-pill);
    color: var(--ink);
    font-size: 16px;
    font-weight: 600;
  }
  .ghost:hover {
    background: var(--hover);
  }
  .next {
    height: var(--play-height);
    min-width: var(--play-min-width);
    padding: 0 32px;
    border-radius: var(--radius-pill);
    background: var(--ink);
    color: var(--on-ink);
    font-size: 18px;
    font-weight: 700;
  }
  .next.accent {
    background: var(--play);
  }
  .next:disabled {
    background: var(--graphite-raised);
    color: var(--ink-faint);
    cursor: default;
  }
  @media (prefers-reduced-motion: reduce) {
    .fill.indeterminate,
    .icon {
      animation: none;
    }
  }
</style>
