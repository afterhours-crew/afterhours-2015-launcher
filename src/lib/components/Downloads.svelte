<script lang="ts">
  import IconAlertTriangle from "@tabler/icons-svelte/icons/alert-triangle";
  import IconCircleCheck from "@tabler/icons-svelte/icons/circle-check";
  import IconDownload from "@tabler/icons-svelte/icons/download";
  import IconRefresh from "@tabler/icons-svelte/icons/refresh";
  import { openReleasePage, openUrl } from "$lib/api/tauri";
  import Bar from "$lib/console/Bar.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { navScope } from "$lib/console/focus";
  import { portal } from "$lib/console/portal";
  import "$lib/console/console.css";
  import type { DownloadAction, DownloadSection } from "$lib/state/downloads";
  import { allQuiet } from "$lib/state/downloads";
  import { components } from "$lib/state/components.svelte";
  import { updater } from "$lib/state/updater.svelte";

  // Downloads, as the console's: a panel from the right edge listing the
  // launcher and each game's components (its server), the version each is
  // at and what can be had for it. Opened from the top row's icon; Circle
  // (Escape) or a click beside it closes it. Cross on a row does what the
  // row offers: update the launcher or a component, check again, or open a
  // release page. A download shows its progress under its row. What the
  // rows say is in state/downloads.ts.
  let { sections, onClose }: { sections: DownloadSection[]; onClose: () => void } = $props();

  let problem = $state<string | null>(null);

  async function run(action: DownloadAction) {
    problem = null;
    if (!action) return;
    try {
      if (action.kind === "install") await updater.install();
      else if (action.kind === "download") await updater.download();
      else if (action.kind === "check") {
        // One press looks for everything: the launcher and every component.
        await Promise.all([updater.check(true), components.checkAll(true)]);
      } else if (action.kind === "component") {
        await components.download(action.game, action.component);
      } else if (action.kind === "notes") await openReleasePage(action.url);
      else await openUrl(action.url);
    } catch (e) {
      problem = String(e instanceof Error ? e.message : e);
    }
  }
</script>

<div class="ps-layer" use:portal>
  <div class="ps-scrim light" role="presentation" onclick={onClose}></div>
  <aside
    class="ps-side panel ps-compact"
    aria-label="Downloads"
    use:navScope={{ onBack: onClose }}
    data-nav-group
    data-nav-first
  >
    <h2 class="title">Downloads</h2>
    {#each sections as section (section.id)}
      <div class="ps-section">{section.title}</div>
      {#each section.rows as row (row.id)}
        <Row
          label={row.label}
          value={row.value}
          description={row.detail}
          chevron={row.action?.kind === "open" || row.action?.kind === "notes"}
          onclick={() => void run(row.action)}
        >
          {#snippet icon()}
            {#if row.tone === "update"}<IconDownload size={18} stroke={1.8} class="update" />
            {:else if row.tone === "busy"}<IconRefresh size={18} stroke={1.8} class="busy" />
            {:else if row.tone === "warn"}<IconAlertTriangle size={18} stroke={1.8} class="warn" />
            {:else}<IconCircleCheck size={18} stroke={1.8} class="plain" />{/if}
          {/snippet}
        </Row>
        {#if row.progress !== null}
          <div class="progress">
            <Bar
              value={row.progress === "unknown" ? null : row.progress}
              label="{row.label} download"
            />
          </div>
        {/if}
      {/each}
    {/each}
    {#if problem}
      <Notice kind="warn">{problem}</Notice>
    {:else if allQuiet(sections)}
      <Notice kind="done">Nothing waits. Everything here is as new as the launcher knows.</Notice>
    {/if}
  </aside>
</div>

<style>
  .panel {
    padding: 70px 8px 24px;
    overflow-y: auto;
  }
  .title {
    margin: 0 14px 10px;
    font-size: 22px;
    font-weight: 500;
    line-height: 1.25;
  }
  /* Under its row, in line with the row's text. */
  .progress {
    margin: -2px 14px 8px;
  }
  .panel :global(.plain) {
    color: var(--ps-soft);
  }
  .panel :global(.update) {
    color: var(--ps-text);
  }
  .panel :global(.warn) {
    color: var(--ps-warn);
  }
  .panel :global(.busy) {
    color: var(--ps-text);
    animation: turn 1.4s linear infinite;
  }
  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .panel :global(.busy) {
      animation: none;
    }
  }
</style>
