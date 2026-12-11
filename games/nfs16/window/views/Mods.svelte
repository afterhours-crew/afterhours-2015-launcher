<script lang="ts">
  import { pickFolder } from "$lib/api/tauri";
  import { api } from "../api/tauri";
  import type { ModsReport } from "../api/types";
  import ModIcon from "../components/ModIcon.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import PictureRow from "$lib/console/PictureRow.svelte";
  import Row from "$lib/console/Row.svelte";
  import SwitchRow from "$lib/console/SwitchRow.svelte";
  import Tabs from "$lib/console/Tabs.svelte";
  import { featureReady } from "../state/capabilities";
  import { formatBytes, formatSaved } from "$lib/state/format";
  import { isLive } from "../state/launchbar";
  import {
    firstChoice,
    modChoices,
    modRows,
    packOf,
    packProblem,
    packStateLabel,
    emptyPackNote,
    canPlayPack,
    playNote,
    playProblem,
    type ModChoice,
    type ModRow,
  } from "../state/mods";
  import { fetchMods } from "../state/modsload";
  import { sampleMode } from "$lib/state/preview";
  import { loadSample } from "../state/preview";
  import { session } from "../state/session.svelte";
  import { UPCOMING } from "$lib/state/upcoming";
  import ModPanel from "./mods/ModPanel.svelte";

  // A game's Mods: the packs Frosty Mod Manager built into the game's
  // ModData, one tab each, the pack the game plays with ticked. A pack's tab
  // starts with its switch ("Play With This Pack": one pack at a time, or
  // none), then its mods as a grid of tiles in load order. Cross (or a
  // click) on a tile opens its details in a panel from the right edge. With Frosty's mods folder known, tiles show
  // each mod's own icon and the panel its author, description, page and
  // pictures; "All Mod Files" lists every mod file there. Everything is only
  // read (src-tauri/src/mods.rs).
  let report = $state<ModsReport | null>(null);
  let failure = $state<string | null>(null);
  let choice = $state<ModChoice | null>(null);
  /** The tile whose details panel is open. */
  let openKey = $state<string | null>(null);
  /** Screenshots by mod file, loaded when a mod with pictures is opened. */
  let shots = $state<Record<string, string[] | "loading" | "failed">>({});

  async function load() {
    failure = null;
    try {
      report = await fetchMods();
      if (!choice || !modChoices(report).some((c) => c.value === choice)) {
        choice = firstChoice(report, session.settings.mod_pack);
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

  // And when the window comes back to the front: a pack built in Frosty Mod
  // Manager meanwhile shows without leaving the page.
  $effect(() => {
    const again = () => void load();
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  });

  let choices = $derived(report ? modChoices(report) : []);
  let pack = $derived(report ? packOf(report, choice) : null);
  let rows = $derived(report ? modRows(report, choice) : []);
  let opened = $derived<ModRow | null>(rows.find((r) => r.key === openKey) ?? null);
  let problem = $derived(pack ? packProblem(pack) : null);

  // The pack the game starts with: the server's `--mod-pack`, which a
  // server without the `mod-packs` capability does not have yet.
  let canPlay = $derived(featureReady(session.info?.server, "mod-play"));
  let picked = $derived(session.settings.mod_pack);
  let pickedPack = $derived(report?.packs.find((p) => p.name === picked) ?? null);
  // The picked pack would be refused at Play: said on every other tab too.
  let blocked = $derived(
    report && picked && (!pickedPack || !canPlayPack(pickedPack))
      ? playProblem(report, picked)
      : null,
  );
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
    const details = opened?.details;
    if (details && details.screenshots > 0) void loadShots(details.file);
  });

  let pictures = $derived.by(() => {
    const file = opened?.details?.file;
    const found = file ? shots[file] : undefined;
    return Array.isArray(found) ? found : [];
  });

  /** Back to the tile that opened the panel, so the keys carry on from it. */
  function close() {
    const key = openKey;
    openKey = null;
    if (key) {
      queueMicrotask(() =>
        document.querySelector<HTMLElement>(`[data-mod-key="${CSS.escape(key)}"]`)?.focus(),
      );
    }
  }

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
  {#if choices.length > 0}
    <Tabs
      items={choices.map((c) => ({
        id: c.value,
        label: c.label,
        tick: canPlay && picked && c.value === `pack:${picked}` ? "the game plays with it" : null,
      }))}
      value={choice ?? choices[0]!.value}
      label="Mod packs"
      onselect={(id) => {
        choice = id;
        openKey = null;
      }}
    />
  {/if}

  {#if !canPlay}
    <Notice
      >Afterhours starts the game without mods for now. Playing with a pack picked here: {UPCOMING.toLowerCase()}.</Notice
    >
  {:else if blocked && pack?.name !== picked}
    <Notice kind="warn">{blocked}</Notice>
    {#if !pickedPack}
      <Row
        label="Play Without Mods"
        description="Forgets the pack that is gone."
        onclick={() => void session.save({ mod_pack: null })}
      />
    {/if}
  {/if}

  {#if choices.length === 0}
    <Notice
      >No mod packs in this game folder yet. To make one: in Frosty Mod Manager, choose Need for
      Speed and this game folder, switch on the mods you want, and press Launch once. The pack then
      shows here.</Notice
    >
  {:else}
    {#if problem}<Notice kind="warn">{problem}</Notice>{/if}
    {#if pack && canPlay}
      <SwitchRow
        label="Play With This Pack"
        description={playNote(pack, picked)}
        checked={picked === pack.name}
        disabled={!canPlayPack(pack) && picked !== pack.name}
        onchange={(on) => void session.save({ mod_pack: on ? pack.name : null })}
      />
      {#if running}
        <Notice>A session is running: a change here applies from the next session.</Notice>
      {/if}
    {/if}
  {/if}

  {#if !report.library}
    <Row
      label="Choose Frosty Mod Manager Folder"
      description="The folder Frosty Mod Manager runs from. Its mod files hold each mod's picture, author and description, which then show here. Only read."
      value="Adds pictures and details"
      chevron
      onclick={pickFrosty}
    />
  {/if}

  {#if choices.length > 0}
    <div class="ps-section">{pack ? "Mods in this pack" : "Every mod file in Frosty's folder"}</div>
    <!-- Part of the page's own list, not a group of its own, so Down from
         the switch lands on the mods and Down from them reaches the rows. -->
    <div class="tiles" role="group" aria-label="Mods">
      {#each rows as row (row.key)}
        <PictureRow
          title={row.title}
          data-mod-key={row.key}
          aria-haspopup="dialog"
          aria-expanded={openKey === row.key}
          onclick={() => (openKey = row.key)}
        >
          {#snippet picture()}<ModIcon icon={row.details?.icon} name={row.title} />{/snippet}
          {[row.version, row.category]
            .filter(Boolean)
            .map((part) => `${part} · `)
            .join("")}<span class="status {row.tone}">{row.status}</span>
        </PictureRow>
      {:else}
        <Notice>{pack ? emptyPackNote(pack) : "No mod files in Frosty's mods folder."}</Notice>
      {/each}
    </div>

    {#if pack}
      <div class="ps-section">About this pack</div>
      <InfoRow label="State" value={packStateLabel(pack.state)} />
      <InfoRow label="Built" value={built(pack.built_utc)} />
      <InfoRow
        label="Size On Disk"
        value={pack.size_bytes === null ? null : formatBytes(pack.size_bytes)}
      />
      {#if pack.path}<InfoRow label="Folder" value={pack.path} mono stack />{/if}
    {/if}
  {/if}

  <div class="ps-section">Frosty Mod Manager</div>
  {#if report.library}
    <Row
      label="Frosty Mod Manager Folder"
      description={session.settings.frosty_dir
        ? `${session.settings.frosty_dir} · its Mods\\NFS16 has the mod files. Only read.`
        : "Found by itself. Pick another folder if Frosty Mod Manager runs from somewhere else. Only read."}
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
    <InfoRow label="Mod Files Folder" value={report.library.dir} mono stack />
  {:else if session.settings.frosty_dir}
    <Notice kind="warn"
      >No mod files folder (Mods\NFS16) in {session.settings.frosty_dir}. Choose the folder Frosty
      Mod Manager runs from.</Notice
    >
    <Row
      label="Forget Frosty Mod Manager Folder"
      description="Mods then show what the packs recorded."
      onclick={forgetFrosty}
    />
  {/if}
  <InfoRow
    label="Frosty's Pack List"
    value={report.manager
      ? report.manager.same_game
        ? "Found, for this game folder"
        : "Found, but for another game folder"
      : "Not found"}
  />
  <InfoRow label="Built Packs Folder" value={report.mod_data} mono stack />

  {#if opened}
    <ModPanel row={opened} {report} {pack} {pictures} onClose={close} />
  {/if}
{/if}

<style>
  /* The mods as the console's items with a picture (PictureRow), two to a
     row. */
  .tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2px 12px;
    margin: 8px 0 6px;
  }
  .tiles > :global(.notice) {
    grid-column: 1 / -1;
  }
  .status.warn {
    color: var(--ps-warn);
  }
</style>
