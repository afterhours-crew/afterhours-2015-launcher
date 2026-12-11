<script lang="ts">
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import type { ComponentInfo, GameComponent, GameModule } from "$lib/games/module";
  import { GAMES, SOURCES } from "$lib/games/registry";
  import { components } from "$lib/state/components.svelte";
  import { releasesHost } from "$lib/state/downloads";

  // Every game's components on this PC (its server): the version in use and
  // whether a newer one is out, how it came here, who signs its releases,
  // what is kept to go back to and where it is; then the game's own rows
  // about it. The same updates are in Downloads.
  const games = GAMES.filter((game) => (game.components ?? []).some((part) => part.info));

  let infos = $state<Record<string, ComponentInfo | null>>({});
  let errors = $state<Record<string, string | null>>({});
  let busy = $state<Record<string, boolean>>({});

  const key = (game: GameModule, part: GameComponent) => `${game.id}:${part.id}`;

  async function load(game: GameModule, part: GameComponent) {
    try {
      infos[key(game, part)] = (await part.info?.()) ?? null;
      errors[key(game, part)] = null;
    } catch (e) {
      errors[key(game, part)] = String(e instanceof Error ? e.message : e);
    }
  }

  $effect(() => {
    for (const game of games) {
      for (const part of game.components ?? []) {
        if (part.info) void load(game, part);
      }
    }
  });

  async function run(game: GameModule, part: GameComponent, action: () => Promise<unknown>) {
    busy[key(game, part)] = true;
    errors[key(game, part)] = null;
    try {
      await action();
    } catch (e) {
      errors[key(game, part)] = String(e instanceof Error ? e.message : e);
    } finally {
      await load(game, part);
      busy[key(game, part)] = false;
    }
  }

  /** Back to the release in use before; the game takes it into use. */
  function goBack(game: GameModule, part: GameComponent) {
    return run(game, part, async () => {
      await part.revert?.();
      await game.updates?.settle?.(part.id);
    });
  }

  function name(game: GameModule, part: GameComponent): string {
    return SOURCES[game.id]?.find((source) => source.id === part.id)?.name ?? part.id;
  }

  function version(game: GameModule, part: GameComponent, info: ComponentInfo): string {
    const state = components.state(game.id, part.id);
    const now = info.details.in_use ?? "Not installed";
    switch (state.phase) {
      case "available":
        return `${now} · ${state.latest?.tag} is available`;
      case "downloading":
      case "installing":
        return `${now} · updating to ${state.latest?.tag}`;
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
      case "bundled":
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
  {#each (game.components ?? []).filter((part) => part.info) as part (part.id)}
    {@const id = key(game, part)}
    {@const info = infos[id] ?? null}
    {@const Details = part.Details}
    <div class="ps-section">{game.name} · {name(game, part)}</div>
    {#if info}
      <InfoRow label="Version" value={version(game, part, info)} mono />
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
          value={info.running?.source === "downloaded"
            ? info.details.program
            : info.running?.path || info.details.program}
          mono
          stack
        />
      {/if}
      {#if info.error}<Notice kind="warn">{info.error}</Notice>{/if}
      <Row
        label="Check for Updates"
        disabled={busy[id]}
        onclick={() => void run(game, part, () => components.check(game.id, part.id, true))}
      />
      {#if info.details.previous && part.revert}
        <Row
          label="Go Back to {info.details.previous}"
          description="The version in use before the last update, kept for this. Never while you're playing."
          disabled={busy[id]}
          onclick={() => void goBack(game, part)}
        />
      {/if}
      {#if part.openFolder}
        <Row
          label="Open Its Folder"
          chevron
          onclick={() => void run(game, part, () => part.openFolder!())}
        />
      {/if}
    {:else if !errors[id]}
      <Notice>Looking…</Notice>
    {/if}
    {#if errors[id]}<Notice kind="warn">{errors[id]}</Notice>{/if}
    {#if Details}<Details />{/if}
  {/each}
{:else}
  <Notice>No game here has components of its own.</Notice>
{/each}
