<script lang="ts">
  import ModIcon from "$lib/components/ModIcon.svelte";
  import type { ModPack, ModsReport } from "$lib/api/types";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import { navScope } from "$lib/console/focus";
  import { portal } from "$lib/console/portal";
  import "$lib/console/console.css";
  import { formatBytes } from "$lib/state/format";
  import { kindLabel, kindNote, linkText, packsWith, type ModRow } from "$lib/state/mods";
  import { reducedMotion } from "$lib/state/motion";

  // One mod's details, in a panel that slides in from the right edge as the
  // console's Options menu does, over the mods grid. Circle (Escape) or a
  // click beside it closes it. Pictures show one at a time and fade to the
  // next every few seconds; the dots pick one with the mouse.
  let {
    row,
    report,
    pack,
    pictures,
    onClose,
  }: {
    row: ModRow;
    report: ModsReport;
    /** The pack the grid shows, or `null` for every mod file. */
    pack: ModPack | null;
    pictures: string[];
    onClose: () => void;
  } = $props();

  let details = $derived(row.details);
  let link = $derived(linkText(details?.link ?? row.entry?.link ?? null));

  const SHOT_SECONDS = 5;
  let shot = $state(0);
  $effect(() => {
    void row.key;
    shot = 0;
  });
  $effect(() => {
    const count = pictures.length;
    if (count < 2 || reducedMotion()) return;
    const timer = setInterval(() => (shot = (shot + 1) % count), SHOT_SECONDS * 1000);
    return () => clearInterval(timer);
  });
</script>

<div class="ps-layer" use:portal>
  <div class="ps-scrim light" role="presentation" onclick={onClose}></div>
  <aside
    class="panel"
    aria-label="{row.title} details"
    use:navScope={{ onBack: onClose }}
    data-nav-group
    data-nav-first
  >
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
    {:else}
      <span class="big-icon"><ModIcon icon={details?.icon} name={row.title} /></span>
    {/if}
    <span class="title">
      <span class="soft">{details ? kindLabel(details.kind) : "Mod"} · {row.status}</span>
      <span class="mod-title">{row.title}</span>
    </span>
    <div class="facts">
      <InfoRow label="Version" value={row.version} />
      {#if details?.author}<InfoRow label="Author" value={details.author} />{/if}
      <InfoRow label="Category" value={row.category} />
      {#if !pack}
        {@const used = packsWith(report, row.file)}
        <InfoRow label="Packs" value={used.length > 0 ? used.join(", ") : "None"} />
      {/if}
      {#if details}<InfoRow label="Size" value={formatBytes(details.size_bytes)} />{/if}
      {#if details?.kind === "collection" && details.contains.length > 0}
        <InfoRow label="Mods" value={details.contains.join(", ")} stack />
      {/if}
      {#if link}<InfoRow label="Mod Page" value={link} stack />{/if}
      <InfoRow label="File" value={row.file} mono stack />
    </div>
    {#if details && kindNote(details)}<p class="note">{kindNote(details)}</p>{/if}
    {#if details?.description}<p class="description">{details.description}</p>{/if}
    {#if !details && !report.library}
      <p class="note">
        Pick the Frosty Mod Manager folder on Mods to see each mod's author, description and
        pictures.
      </p>
    {/if}
  </aside>
</div>

<style>
  .light {
    background: rgba(0, 0, 0, 0.25);
  }
  .panel {
    position: fixed;
    z-index: 51;
    top: 0;
    right: 0;
    bottom: 0;
    width: 400px;
    padding: 70px 22px 24px;
    box-sizing: border-box;
    overflow-y: auto;
    background: linear-gradient(90deg, rgba(40, 41, 47, 0.97), rgba(26, 27, 31, 0.97));
    display: flex;
    flex-direction: column;
    gap: 14px;
    animation: ps-slide 260ms var(--ps-ease);
  }
  /* One picture at a time, fading into the next. */
  .shots {
    position: relative;
    flex: 0 0 auto;
    aspect-ratio: 16 / 9;
    border-radius: 8px;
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
    .panel {
      animation: none;
    }
    .shots img,
    .dots button {
      transition: none;
    }
  }
  .big-icon {
    flex: 0 0 auto;
    width: 112px;
    height: 112px;
    border-radius: 12px;
    overflow: hidden;
  }
  .title {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .soft {
    color: var(--ps-soft);
    font-size: 14px;
  }
  .mod-title {
    font-size: 22px;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .facts {
    margin: 0 -22px;
  }
  .facts :global(.info) {
    min-height: 0;
    padding: 9px 22px;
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
