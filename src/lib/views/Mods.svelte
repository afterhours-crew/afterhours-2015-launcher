<script lang="ts">
  import IconPuzzle from "@tabler/icons-svelte/icons/puzzle";
  import { api, pickFolder } from "$lib/api/tauri";
  import type { ModsReport } from "$lib/api/types";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Select from "$lib/console/Select.svelte";
  import { formatBytes, formatSaved } from "$lib/state/format";
  import {
    firstChoice,
    kindLabel,
    kindNote,
    linkText,
    modChoices,
    modRows,
    packOf,
    packProblem,
    packStateLabel,
    packsWith,
    playChoices,
    playProblem,
    summaryLine,
    type ModChoice,
    type ModRow,
  } from "$lib/state/mods";
  import { featureReady } from "$lib/state/capabilities";
  import { isLive } from "$lib/state/launchbar";
  import { reducedMotion } from "$lib/state/motion";
  import { loadSample, sampleMode } from "$lib/state/preview";
  import { session } from "$lib/state/session.svelte";
  import { UPCOMING } from "$lib/state/upcoming";

  // A game's Mods: the packs Frosty Mod Manager built into the game's
  // ModData and the mods in each, in load order. With Frosty's mods folder
  // known, each mod also shows its author, description, page and pictures,
  // and "All Mod Files" lists every mod file there. Everything is only
  // read (src-tauri/src/mods.rs).
  let report = $state<ModsReport | null>(null);
  let failure = $state<string | null>(null);
  let choice = $state<ModChoice | null>(null);
  let selectedKey = $state<string | null>(null);
  /** Screenshots by mod file, loaded when a mod with pictures is picked. */
  let shots = $state<Record<string, string[] | "loading" | "failed">>({});

  async function load() {
    failure = null;
    try {
      if (sampleMode && loadSample) {
        report = (await loadSample()).SAMPLE_MODS;
      } else {
        report = await api.gameMods();
      }
      if (!choice || !modChoices(report).some((c) => c.value === choice)) {
        choice = firstChoice(report);
      }
    } catch (e) {
      failure = String(e instanceof Error ? e.message : e);
    }
  }

  $effect(() => {
    // Again when the game folder or Frosty's folder changes.
    void session.settings.game_dir;
    void session.settings.frosty_dir;
    void load();
  });

  let choices = $derived(report ? modChoices(report) : []);
  let pack = $derived(report ? packOf(report, choice) : null);
  let rows = $derived(report ? modRows(report, choice) : []);
  let selected = $derived<ModRow | null>(
    rows.find((r) => r.key === selectedKey) ?? rows[0] ?? null,
  );
  let problem = $derived(pack ? packProblem(pack) : null);

  // The pack the game starts with: the server's `--mod-pack`, which a
  // server without the `mod-packs` capability does not have yet.
  let canPlay = $derived(featureReady(session.info?.server, "mod-play"));
  let picked = $derived(session.settings.mod_pack ?? "");
  let playWarning = $derived(report ? playProblem(report, picked || null) : null);
  let running = $derived(session.running || isLive(session.status?.state));

  async function loadShots(file: string) {
    if (shots[file]) return;
    shots[file] = "loading";
    try {
      if (sampleMode && loadSample) {
        const { sampleScreenshot, SAMPLE_MODS } = await loadSample();
        const n = SAMPLE_MODS.library?.mods.find((m) => m.file === file)?.screenshots ?? 0;
        shots[file] = Array.from({ length: n }, (_, i) => sampleScreenshot(30 + i * 70, i + 1));
      } else {
        shots[file] = await api.modScreenshots(file);
      }
    } catch {
      shots[file] = "failed";
    }
  }

  $effect(() => {
    const details = selected?.details;
    if (details && details.screenshots > 0) void loadShots(details.file);
  });

  let pictures = $derived.by(() => {
    const file = selected?.details?.file;
    const found = file ? shots[file] : undefined;
    return Array.isArray(found) ? found : [];
  });

  // The pictures show one at a time and fade to the next every few
  // seconds, as the console's game art does, so a controller sees them all
  // without a row to scroll. The dots under them pick one with the mouse.
  const SHOT_SECONDS = 5;
  let shot = $state(0);
  $effect(() => {
    void selected?.key;
    shot = 0;
  });
  $effect(() => {
    const count = pictures.length;
    if (count < 2 || reducedMotion()) return;
    const timer = setInterval(() => (shot = (shot + 1) % count), SHOT_SECONDS * 1000);
    return () => clearInterval(timer);
  });

  async function pickFrosty() {
    const chosen = await pickFolder("Choose the Frosty Mod Manager folder");
    if (!chosen) return;
    await session.save({ frosty_dir: chosen });
  }

  async function forgetFrosty() {
    await session.save({ frosty_dir: null });
  }

  function built(utc: string | null): string {
    return utc ? formatSaved(utc, new Date()) : "—";
  }
</script>

{#if failure}
  <Notice kind="warn">{failure}</Notice>
{:else if !report}
  <Notice>Looking for mods…</Notice>
{:else}
  {@const summary = summaryLine(report)}
  {#if summary}<div class="ps-section">{summary}</div>{/if}
  {#if canPlay}
    <Select
      label="Play With"
      description="The pack the game starts with, as Frosty Mod Manager built it. Afterhours only reads packs; build or change them in Frosty Mod Manager."
      options={playChoices(report)}
      value={picked}
      onchange={(next) => void session.save({ mod_pack: next || null })}
    />
    {#if playWarning}<Notice kind="warn">{playWarning}</Notice>{/if}
    {#if running}
      <Notice>A session is running: a different pack applies from the next session.</Notice>
    {/if}
  {:else}
    <Notice
      >Afterhours starts the game without mods for now. Playing with a pack picked here: {UPCOMING.toLowerCase()}.</Notice
    >
  {/if}

  {#if choices.length === 0}
    <Notice
      >No mod packs in this game folder. Frosty Mod Manager builds a pack in ModData the first time
      it launches the game with mods.</Notice
    >
  {:else}
    <div class="filters">
      <Select
        label="Show"
        description="A pack Frosty Mod Manager built for this game, or every mod file in its mods folder."
        options={choices}
        value={choice ?? choices[0]!.value}
        onchange={(next) => {
          choice = next;
          selectedKey = null;
        }}
      />
      {#if pack}
        <InfoRow label="State" value={packStateLabel(pack.state)} />
        <InfoRow label="Built" value={built(pack.built_utc)} />
      {/if}
    </div>

    {#if problem}<Notice kind="warn">{problem}</Notice>{/if}

    <div class="split">
      <div class="list" role="group" aria-label="Mod list" data-nav-group>
        <div class="grid header" aria-hidden="true">
          <span></span>
          <span>Mod</span>
          <span>Category</span>
          <span class="right">{pack ? "In This Pack" : "Used By"}</span>
        </div>
        {#each rows as row (row.key)}
          <button
            type="button"
            class="mod grid ps-hl"
            data-nav
            aria-pressed={selected?.key === row.key}
            onfocus={() => (selectedKey = row.key)}
            onclick={() => (selectedKey = row.key)}
          >
            <span class="icon" aria-hidden="true">
              {#if row.details?.icon}<img src={row.details.icon} alt="" />{:else}<IconPuzzle
                  size={20}
                  stroke={1.6}
                />{/if}
            </span>
            <span class="name"
              >{row.title}{#if row.version}<span class="soft version">{row.version}</span
                >{/if}</span
            >
            <span class="category">{row.category ?? "—"}</span>
            <span class="status {row.tone}">{row.status}</span>
          </button>
        {:else}
          <Notice
            >{pack
              ? "Frosty Mod Manager did not record a mod list in this pack."
              : "No mod files in Frosty's mods folder."}</Notice
          >
        {/each}
      </div>

      {#if selected}
        {@const details = selected.details}
        <aside aria-label="Selected mod">
          {#if pictures.length > 0}
            <div class="shots" role="group" aria-label="Screenshots">
              {#each pictures as src, i (i)}<img
                  {src}
                  alt="Screenshot {i + 1} of {pictures.length}"
                  class:on={i === shot % pictures.length}
                  aria-hidden={i === shot % pictures.length ? undefined : "true"}
                />{/each}
              {#if pictures.length > 1}
                <div class="dots">
                  {#each pictures as _, i (i)}<button
                      type="button"
                      class:on={i === shot % pictures.length}
                      aria-label="Show screenshot {i + 1}"
                      onclick={() => (shot = i)}
                    ></button>{/each}
                </div>
              {/if}
            </div>
          {:else if details?.icon}
            <img class="big-icon" src={details.icon} alt="" />
          {/if}
          <span class="title">
            <span class="soft">{details ? kindLabel(details.kind) : "Mod"}</span>
            <span class="mod-title">{selected.title}</span>
          </span>
          <div class="facts">
            <InfoRow label="Version" value={selected.version} />
            {#if details?.author}<InfoRow label="Author" value={details.author} />{/if}
            <InfoRow label="Category" value={selected.category} />
            {#if report && !pack}
              {@const used = packsWith(report, selected.file)}
              <InfoRow label="Packs" value={used.length > 0 ? used.join(", ") : "None"} />
            {/if}
            {#if details}<InfoRow label="Size" value={formatBytes(details.size_bytes)} />{/if}
            {#if details?.kind === "collection" && details.contains.length > 0}
              <InfoRow label="Mods" value={details.contains.join(", ")} stack />
            {/if}
            {#if linkText(details?.link ?? selected.entry?.link ?? null)}
              <InfoRow
                label="Mod Page"
                value={linkText(details?.link ?? selected.entry?.link ?? null)}
                stack
              />
            {/if}
            <InfoRow label="File" value={selected.file} mono stack />
          </div>
          {#if details && kindNote(details)}<p class="note">{kindNote(details)}</p>{/if}
          {#if details?.description}<p class="description">{details.description}</p>{/if}
          {#if !details && !report?.library}
            <p class="note">
              Pick the Frosty Mod Manager folder below to see each mod's author, description and
              pictures.
            </p>
          {/if}
        </aside>
      {/if}
    </div>

    {#if pack}
      <div class="ps-section">This pack</div>
      <InfoRow
        label="Size On Disk"
        value={pack.size_bytes === null ? null : formatBytes(pack.size_bytes)}
      />
      {#if pack.path}<InfoRow label="Folder" value={pack.path} mono stack />{/if}
    {/if}
  {/if}

  <div class="ps-section">Frosty Mod Manager</div>
  <Row
    label="Frosty Mod Manager Folder"
    description={session.settings.frosty_dir
      ? `${session.settings.frosty_dir} · its Mods\\NFS16 has the mod files. Only read.`
      : "Not chosen. Pick the folder Frosty Mod Manager runs from to see each mod's author, description and pictures. Only read."}
    value="Change"
    chevron
    onclick={pickFrosty}
  />
  {#if session.settings.frosty_dir}
    <Row
      label="Forget Frosty Mod Manager Folder"
      description="Mods then show what the packs recorded."
      onclick={forgetFrosty}
    />
  {/if}
  <InfoRow
    label="Mod Files"
    value={report.library?.dir ?? "Not found"}
    mono={!!report.library}
    stack={!!report.library}
  />
  <InfoRow
    label="Frosty Settings"
    value={report.manager
      ? report.manager.same_game
        ? "Found, for this game folder"
        : "Found, for another game folder"
      : "Not found"}
  />
  <InfoRow label="Packs Folder" value={report.mod_data} mono stack />
{/if}

<style>
  .filters {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0 10px;
    align-items: center;
  }
  .split {
    display: flex;
    align-items: flex-start;
    gap: 20px;
    margin-top: 14px;
  }
  .list {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  aside {
    position: sticky;
    top: 0;
    flex: 0 0 260px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
  }
  .grid {
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr) 92px 132px;
    gap: 10px;
    align-items: center;
    padding: 0 14px;
  }
  .header {
    padding-bottom: 6px;
    font-size: 13px;
    color: var(--ps-dim);
  }
  .mod {
    min-height: 52px;
    padding-top: 6px;
    padding-bottom: 6px;
    border-radius: var(--ps-radius);
    color: var(--ps-text);
    text-align: left;
    font-size: 16px;
    background: transparent;
  }
  .mod::after {
    content: "";
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: -1px;
    height: 1px;
    background: var(--ps-line);
  }
  .mod:focus::after {
    opacity: 0;
  }
  .mod[aria-pressed="true"]:not(:focus) {
    background-color: rgba(255, 255, 255, 0.04);
  }
  .icon {
    width: 36px;
    height: 36px;
    border-radius: 6px;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: rgba(255, 255, 255, 0.06);
    color: var(--ps-soft);
  }
  .icon img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .soft {
    color: var(--ps-soft);
    font-size: 14px;
  }
  .version {
    margin-left: 8px;
  }
  .category {
    font-size: 15px;
    color: var(--ps-soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .right,
  .status {
    text-align: right;
  }
  .status {
    font-size: 15px;
  }
  .status.soft {
    color: var(--ps-soft);
  }
  .status.warn {
    color: #ffd772;
  }
  /* One picture at a time, fading into the next. */
  .shots {
    position: relative;
    aspect-ratio: 16 / 9;
    border-radius: 6px;
    overflow: hidden;
    background: rgba(0, 0, 0, 0.3);
  }
  .shots img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 700ms var(--ps-ease);
  }
  .shots img.on {
    opacity: 1;
  }
  .dots {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 8px;
    display: flex;
    justify-content: center;
    gap: 6px;
  }
  .dots button {
    width: 6px;
    height: 6px;
    padding: 0;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.45);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
    transition:
      width 200ms var(--ps-ease),
      background 200ms ease;
  }
  .dots button.on {
    width: 16px;
    border-radius: 3px;
    background: #fff;
  }
  @media (prefers-reduced-motion: reduce) {
    .shots img,
    .dots button {
      transition: none;
    }
  }
  .big-icon {
    width: 96px;
    height: 96px;
    border-radius: 10px;
    object-fit: cover;
  }
  .title {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .mod-title {
    font-size: 20px;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .facts {
    margin: 0 -16px;
  }
  .facts :global(.info) {
    min-height: 0;
    padding: 9px 16px;
  }
  .note,
  .description {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--ps-soft);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .description {
    color: var(--ps-text);
  }
</style>
