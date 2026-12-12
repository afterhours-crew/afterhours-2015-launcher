<script lang="ts">
  import { untrack } from "svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Timeline from "$lib/console/Timeline.svelte";
  import { featureReady } from "../../state/capabilities";
  import { current, records } from "../../state/records.svelte";
  import { session } from "../../state/session.svelte";
  import { storyStops, storySummary } from "../../state/story";
  import { followStory } from "../../state/story-follow.svelte";

  // Opening from the hub lands on the save. Moving across tabs keeps tab focus.
  const focusCheckpoint = !document.activeElement?.closest('[role="tablist"]');
  let ready = $derived(featureReady(session.info?.server, "story"));
  let story = $derived(current(records.story));
  let summary = $derived(story ? storySummary(story) : null);
  let items = $derived(
    story
      ? storyStops(story).map((stop) => ({
          id: stop.id,
          label: stop.label,
          current: stop.saved,
          done: stop.done,
          status: stop.saved ? "You are here" : stop.done ? "Completed" : "Upcoming",
        }))
      : [],
  );

  followStory();
  $effect(() => {
    void session.settings.data_dir;
    void session.settings.server?.url;
    if (ready) untrack(() => void records.loadStory());
  });
</script>

{#if !ready}
  <Notice>Story progress is unavailable on this server.</Notice>
{:else}
  {#if records.story.kind === "error"}
    <Notice kind="warn">{records.story.message}</Notice>
    <Row label="Try again" onclick={() => records.loadStory()} />
  {/if}
  {#if story}
    <div class="ps-section">Prologue{summary?.percent != null ? ` · ${summary.percent}%` : ""}</div>
    {#if items.length}
      <Timeline label="Story checkpoints" {items} focusOnOpen={focusCheckpoint} />
    {:else}
      <Notice>No checkpoints reported.</Notice>
    {/if}
  {:else if records.story.kind !== "error"}
    <Notice>Reading your story…</Notice>
  {/if}
{/if}
