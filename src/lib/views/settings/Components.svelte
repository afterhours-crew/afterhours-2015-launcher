<script lang="ts">
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import type { ComponentInfo } from "$lib/api/components";
  import { GAMES, SOURCES } from "$lib/games/registry";
  import { fraction, progressText } from "$lib/state/componentflow";
  import { components } from "$lib/state/components.svelte";
  import { releasesHost } from "$lib/state/downloads";
  import Bar from "$lib/console/Bar.svelte";

  // Every game's components on this PC (its server), as games/games.json
  // names them: the version in use and whether a newer one is out, how it
  // came here, who signs its releases, what is kept to go back to and where
  // it is; then the game's own rows about it. A component that is not
  // installed says so and offers Download; Download and Update are the
  // same download as in Downloads and the game's hub (GUI-CMP-002, 003).
  const games = GAMES.filter((game) => (SOURCES[game.id] ?? []).length > 0);
  let errors = $state<Record<string, string | null>>({});

  $effect(() => void components.refresh());

  async function run(key: string, action: () => Promise<unknown>) {
    errors[key] = null;
    try {
      await action();
    } catch (e) {
      errors[key] = String(e instanceof Error ? e.message : e);
    }
  }

  function version(game: string, id: string, info: ComponentInfo | null): string {
    const state = components.state(game, id);
    const now = info?.details.in_use ?? "Not installed";
    switch (state.phase) {
      case "available":
        return `${now} · ${state.latest?.tag} is available`;
      case "downloading":
        return `${now} · downloading ${state.latest?.tag}${
          progressText(state.progress) ? ` · ${progressText(state.progress)}` : ""
        }`;
      case "installing":
        return `${now} · installing ${state.latest?.tag}`;
      case "waiting":
        return `${now} · ${state.latest?.tag} waits`;
      default:
        return now;
    }
  }

  function origin(info: ComponentInfo): string {
    switch (info.running?.source) {
      case "override":
        return "A development build (AFTERHOURS_EXE)";
      case "earlier":
        return "The copy an earlier launcher installed beside this one; it could not be taken over";
    }
    switch (info.details.origin) {
      case "downloaded":
        return "Downloaded and checked against its publisher's signature";
      case "taken-over":
        return "Taken over from the copy an earlier launcher installed";
      default:
        return "Nothing installed yet";
    }
  }

  function when(utc: string | null): string | null {
    return utc ? new Date(utc).toLocaleString() : null;
  }
</script>

{#each games as game (game.id)}
  {#each SOURCES[game.id] ?? [] as source (source.id)}
    {@const key = `${game.id}:${source.id}`}
    {@const info = components.info(game.id, source.id)}
    {@const state = components.state(game.id, source.id)}
    {@const Details = game.componentDetails?.[source.id]}
    {@const missing = info?.details.in_use === null}
    {@const running = state.phase === "downloading" || state.phase === "installing"}
    <div class="ps-section">{game.name} · {source.name}</div>
    <InfoRow label="Version" value={version(game.id, source.id, info)} mono />
    {#if running}
      <div class="bar">
        <Bar
          value={state.phase === "installing" ? 1 : fraction(state.progress)}
          label="{source.name} download"
        />
      </div>
    {/if}
    {#if state.message && (state.phase === "error" || state.phase === "waiting")}
      <Notice kind="warn">{state.message}</Notice>
    {/if}
    {#if missing && !running}
      <Row
        label="Download"
        description="Needed to play {game.name}. It is checked against its publisher's signature, then installed."
        onclick={() => void run(key, () => components.download(game.id, source.id))}
      />
    {:else if state.phase === "available" || state.phase === "waiting"}
      <Row
        label="Update to {state.latest?.tag}"
        description="It never installs while you're playing, and your saves are copied first."
        onclick={() => void run(key, () => components.download(game.id, source.id))}
      />
    {/if}
    {#if info}
      <InfoRow label="Came From" value={origin(info)} stack />
      {#if info.details.installed_utc}
        <InfoRow label="Installed" value={when(info.details.installed_utc)} />
      {/if}
      <InfoRow
        label="Signed With"
        value={info.details.key_id
          ? `Key ${info.details.key_id}`
          : "No key: it is not downloaded or updated"}
        mono
      />
      <InfoRow label="Releases From" value={releasesHost(info.details.releases)} mono />
      {#if info.details.program || info.running?.path}
        <InfoRow
          label="Program"
          value={info.running && info.running.source !== "downloaded"
            ? info.running.path
            : info.details.program}
          mono
          stack
        />
      {/if}
      {#if info.error && !missing}<Notice kind="warn">{info.error}</Notice>{/if}
    {/if}
    {#if !missing}
      <Row
        label="Check for Updates"
        disabled={running}
        onclick={() => void run(key, () => components.check(game.id, source.id, true))}
      />
    {/if}
    {#if info?.details.previous}
      <Row
        label="Go Back to {info.details.previous}"
        description="The version in use before the last update, kept for this. Never while you're playing."
        disabled={running}
        onclick={() => void run(key, () => components.goBack(game.id, source.id))}
      />
    {/if}
    <Row
      label="Open Its Folder"
      chevron
      onclick={() => void run(key, () => components.openFolder(game.id, source.id))}
    />
    {#if errors[key]}<Notice kind="warn">{errors[key]}</Notice>{/if}
    {#if Details}<Details />{/if}
  {/each}
{:else}
  <Notice>No game here has components of its own.</Notice>
{/each}

<style>
  .bar {
    padding: 4px 0 10px;
  }
</style>
