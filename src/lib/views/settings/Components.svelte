<script lang="ts">
  import IconChevronLeft from "@tabler/icons-svelte/icons/chevron-left";
  import Bar from "$lib/console/Bar.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import type { ComponentInfo } from "$lib/api/components";
  import { GAMES, SOURCES } from "$lib/games/registry";
  import { fraction, progressText } from "$lib/state/componentflow";
  import { components } from "$lib/state/components.svelte";
  import { releasesHost } from "$lib/state/downloads";

  // Settings → Components, in two levels as the console's settings: first
  // every game's components (as games/games.json names them), each a row
  // with its game and where it is; choosing one replaces the list with its
  // page: what to do with it now, what it is, then the game's own rows about
  // it. Circle on a component's page goes back to the list. Download and
  // Update are the same download as in Downloads and the game's hub
  // (GUI-CMP-002, 003).
  const items = GAMES.flatMap((game) =>
    (SOURCES[game.id] ?? []).map((source) => ({
      key: `${game.id}:${source.id}`,
      game,
      source,
    })),
  );

  let shownKey = $state<string | null>(null);
  let shown = $derived(items.find((item) => item.key === shownKey) ?? null);
  let error = $state<string | null>(null);

  $effect(() => void components.refresh());

  function open(key: string) {
    error = null;
    shownKey = key;
  }

  function up() {
    shownKey = null;
  }

  // Circle on a component's page goes up to the list, as a deeper settings
  // page does; a dialog or keyboard over it closes first by itself.
  function circle(event: KeyboardEvent) {
    if (!shown || event.defaultPrevented) return;
    if (event.key !== "Escape" && event.key !== "Backspace") return;
    const el = event.target as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA"].includes(el.tagName))) return;
    if (document.querySelectorAll("[data-nav-scope]").length > 1) return;
    event.preventDefault();
    up();
  }

  async function run(action: () => Promise<unknown>) {
    error = null;
    try {
      await action();
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    }
  }

  /** Where a component is, in a few words: for its row and its page. */
  function status(game: string, id: string): string {
    const state = components.state(game, id);
    const now = components.version(game, id);
    switch (state.phase) {
      case "checking":
        return "Checking…";
      case "available":
        return now ? `${state.latest?.tag} available` : "Not installed";
      case "downloading": {
        const amount = progressText(state.progress);
        return amount ? `Downloading · ${amount}` : "Downloading";
      }
      case "installing":
        return "Installing…";
      case "waiting":
        return `${state.latest?.tag} waits`;
      case "error":
        return now ?? "Not installed";
    }
    if (components.info(game, id) === null) return "…";
    return now ?? "Not installed";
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

<svelte:window onkeydowncapture={circle} />

{#if !shown}
  <div class="ps-enter">
    {#each items as item (item.key)}
      <Row
        label={item.source.name}
        description={item.game.name}
        value={status(item.game.id, item.source.id)}
        chevron
        onclick={() => open(item.key)}
      />
    {:else}
      <Notice>No game here has components of its own.</Notice>
    {/each}
  </div>
{:else}
  {@const { game, source } = shown}
  {@const info = components.info(game.id, source.id)}
  {@const state = components.state(game.id, source.id)}
  {@const Details = game.componentDetails?.[source.id]}
  {@const missing = info?.details.in_use === null}
  {@const running = state.phase === "downloading" || state.phase === "installing"}
  <div class="ps-enter">
    <Row label="All Components" value="{game.name} · {source.name}" onclick={up}>
      {#snippet icon()}<IconChevronLeft size={20} stroke={1.8} />{/snippet}
    </Row>

    <div class="ps-section">{source.name}</div>
    <InfoRow label="Version" value={status(game.id, source.id)} mono />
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
        onclick={() => void run(() => components.download(game.id, source.id))}
      />
    {:else if state.phase === "available" || state.phase === "waiting"}
      <Row
        label="Update to {state.latest?.tag}"
        description="It never installs while you're playing, and your saves are copied first."
        onclick={() => void run(() => components.download(game.id, source.id))}
      />
    {/if}
    {#if !missing}
      <Row
        label="Check for Updates"
        disabled={running}
        onclick={() => void run(() => components.check(game.id, source.id, true))}
      />
    {/if}
    {#if info?.details.previous}
      <Row
        label="Go Back to {info.details.previous}"
        description="The version in use before the last update, kept for this. Never while you're playing."
        disabled={running}
        onclick={() => void run(() => components.goBack(game.id, source.id))}
      />
    {/if}
    {#if error}<Notice kind="warn">{error}</Notice>{/if}

    {#if info}
      <div class="ps-section">Details</div>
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
      <Row
        label="Open Its Folder"
        chevron
        onclick={() => void run(() => components.openFolder(game.id, source.id))}
      />
    {/if}

    {#if Details}
      <div class="ps-section">From {game.name}</div>
      <Details />
    {/if}
  </div>
{/if}

<style>
  .bar {
    padding: 4px 0 10px;
  }
</style>
