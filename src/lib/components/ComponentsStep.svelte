<script lang="ts">
  import { untrack } from "svelte";
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import Bar from "$lib/console/Bar.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { inTauri } from "$lib/api/tauri";
  import { SOURCES } from "$lib/games/registry";
  import { fraction, progressText } from "$lib/state/componentflow";
  import { components } from "$lib/state/components.svelte";
  import { sampleMode } from "$lib/state/preview";

  // A setup step any game can use: its components, installed. Each one the
  // list names for the game that is not installed is downloaded, checked and
  // installed at once, one after the other, with its progress; the same
  // download as everywhere else (GUI-CMP-012). The step is done when every
  // one is installed; `done` says so, for the game's Next.
  let { game, done = $bindable(false) }: { game: string; done?: boolean } = $props();

  let sources = $derived(SOURCES[game] ?? []);
  let started = false;

  $effect(() => {
    done = components.allInstalled(game);
  });

  async function installAll() {
    await components.refresh();
    for (const source of sources) {
      if (components.version(game, source.id) === null) {
        await components.download(game, source.id);
      }
    }
  }

  $effect(() => {
    if (started || !(inTauri || sampleMode)) return;
    started = true;
    untrack(() => void installAll());
  });
</script>

{#each sources as source (source.id)}
  {@const state = components.state(game, source.id)}
  {@const version = components.version(game, source.id)}
  {#if version}
    <InfoRow label={source.name}>
      <span class="ok">{version} <IconCheck size={18} stroke={2} aria-label="Installed" /></span>
    </InfoRow>
  {:else if state.phase === "downloading" || state.phase === "installing"}
    <InfoRow
      label={state.phase === "installing"
        ? `Installing ${source.name}`
        : `Downloading ${source.name}`}
      value="{state.latest?.tag ?? ''}{progressText(state.progress)
        ? ` · ${progressText(state.progress)}`
        : ''}"
      mono
    />
    <div class="bar">
      <Bar
        value={state.phase === "installing" ? 1 : fraction(state.progress)}
        label="{source.name} download"
      />
    </div>
  {:else if state.phase === "error" || state.phase === "waiting"}
    <Notice kind="warn">{state.message}</Notice>
    <Row label="Try Again" onclick={() => void installAll()} />
  {:else if !inTauri && !sampleMode}
    <Notice>{source.name} is downloaded in the launcher's own window.</Notice>
  {:else}
    <Notice>Looking for the latest {source.name.toLowerCase()}…</Notice>
  {/if}
{/each}

<style>
  .ok {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .bar {
    padding: 4px 0 8px;
  }
</style>
