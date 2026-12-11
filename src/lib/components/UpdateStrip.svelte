<script lang="ts">
  import IconAlertTriangle from "@tabler/icons-svelte/icons/alert-triangle";
  import IconDownload from "@tabler/icons-svelte/icons/download";
  import { openReleasePage } from "$lib/api/tauri";
  import Bar from "$lib/console/Bar.svelte";
  import Button from "$lib/console/Button.svelte";
  import "$lib/console/console.css";
  import { SOURCES } from "$lib/games/registry";
  import { fraction, progressText } from "$lib/state/componentflow";
  import { components } from "$lib/state/components.svelte";

  // A game's own updates, for its hub, above Play: that a newer release of
  // one of its components (its server) is there, with Update and its
  // release notes; the download as it runs; why it waits; what went wrong.
  // Nothing is shown while there is nothing to say. The same updates are in
  // the launcher's Downloads; this is the shortcut where the game is played.
  let { game }: { game: string } = $props();

  let items = $derived(
    (SOURCES[game] ?? [])
      .map((source) => ({ source, state: components.state(game, source.id) }))
      .filter(({ state }) => !["idle", "checking", "done"].includes(state.phase)),
  );
</script>

{#if items.length > 0}
  <!-- Room above Play only while there is something to say. -->
  <div class="strips">
    {#each items as { source, state } (source.id)}
      {@const tag = state.latest?.tag ?? ""}
      <div class="strip" class:warn={state.phase === "error"} role="status">
        <span class="what">
          {#if state.phase === "error"}<IconAlertTriangle
              size={18}
              stroke={1.8}
              aria-hidden="true"
            />
          {:else}<IconDownload size={18} stroke={1.8} aria-hidden="true" />{/if}
          <span class="words">
            {#if state.phase === "available" && state.missing}
              <span class="title">{source.name} needed to play</span>
              <span class="more">{tag} is ready to download.</span>
            {:else if state.phase === "available"}
              <span class="title">{source.name} {tag} is available</span>
            {:else if state.phase === "downloading"}
              <span class="title"
                >Downloading {source.name.toLowerCase()}
                {tag}{progressText(state.progress)
                  ? ` · ${progressText(state.progress)}`
                  : ""}</span
              >
            {:else if state.phase === "installing"}
              <span class="title">Installing {source.name.toLowerCase()} {tag}…</span>
            {:else if state.phase === "waiting"}
              <span class="title">{source.name} {tag} waits</span>
              <span class="more">{state.message}</span>
            {:else if state.missing && !tag}
              <span class="title">{source.name} is not installed</span>
              <span class="more">{state.message}</span>
            {:else}
              <span class="title">{source.name} {tag} did not install</span>
              <span class="more">{state.message}</span>
            {/if}
          </span>
        </span>
        {#if state.phase === "downloading" || state.phase === "installing"}
          <span class="bar"
            ><Bar
              value={state.phase === "installing" ? 1 : fraction(state.progress)}
              label="{source.name} download"
            /></span
          >
        {:else}
          <span class="buttons">
            <Button
              label={state.phase !== "available"
                ? "Try Again"
                : state.missing
                  ? "Download"
                  : "Update"}
              small
              onclick={() =>
                void (state.latest
                  ? components.update(game, source.id)
                  : components.check(game, source.id, true))}
            />
            {#if state.latest?.url}
              <Button
                label="Details"
                small
                onclick={() => void openReleasePage(state.latest!.url!)}
              />
            {/if}
          </span>
        {/if}
      </div>
    {/each}
  </div>
{/if}

<style>
  /* Under the game's facts, and close above Play (whose own top margin is
     26 px). */
  .strips {
    margin: 22px 0 -12px;
  }
  .strip {
    display: flex;
    align-items: center;
    gap: 18px;
    max-width: 640px;
    margin: 0 0 8px;
    padding: 10px 14px;
    border-radius: 10px;
    background: linear-gradient(rgba(58, 60, 68, 0.86), rgba(28, 29, 34, 0.92));
    color: var(--ps-text);
    text-shadow: none;
  }
  .warn :global(svg) {
    color: var(--ps-warn);
  }
  .what {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .words {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .title {
    font-size: 15px;
    line-height: 1.3;
  }
  .more {
    font-size: 12.5px;
    line-height: 1.35;
    color: var(--ps-soft);
  }
  .bar {
    flex: 0 0 180px;
  }
  .buttons {
    flex: 0 0 auto;
    display: flex;
    gap: 8px;
  }
</style>
