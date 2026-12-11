<script lang="ts">
  import { passive } from "$lib/console/passive";
  import { untrack } from "svelte";
  import IconAlertTriangle from "@tabler/icons-svelte/icons/alert-triangle";
  import IconBrandPatreon from "@tabler/icons-svelte/icons/brand-patreon";
  import IconFlag3 from "@tabler/icons-svelte/icons/flag-3";
  import IconX from "@tabler/icons-svelte/icons/x";
  import { openUrl } from "$lib/api/tauri";
  import Mark from "$lib/components/Mark.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { formatCount } from "$lib/state/format";
  import { lastSession } from "../state/garage";
  import { isLive } from "../state/launchbar";
  import { current, records } from "../state/records.svelte";
  import { go } from "../nav";
  import { launcher } from "$lib/state/launcher.svelte";
  import { session } from "../state/session.svelte";
  import { storySummary } from "../state/story";
  import { followStory } from "../state/story-follow.svelte";
  import { supportLinks } from "$lib/state/support";

  // A game's Overview: the prologue's progress while it is under way, how the
  // last session went and the server's messages. The game page's band above
  // already shows the server state, REP and bank. Now and then (not every
  // open: src/lib/state/support.ts) it ends with one quiet line and the
  // Patreon link (canvas J2).
  followStory();
  let story = $derived(current(records.story));
  let prologue = $derived(story ? storySummary(story) : null);
  // In a running game the done steps are striped: the prologue keeps
  // nothing until it is complete.
  let pending = $derived(isLive(session.status?.state) && session.status?.game_running === true);

  let support = $derived(launcher.supportNudge ? supportLinks() : []);
  let sessions = $derived(current(records.sessions)?.sessions ?? null);
  let last = $derived(lastSession(session.status, sessions, new Date()));
  let supportError = $state<string | null>(null);

  $effect(() => {
    if (records.canSessions) untrack(() => void records.loadSessions());
  });

  const dots = {
    ready: "var(--status-ready)",
    warn: "var(--status-warn)",
    info: "var(--status-info)",
  };

  async function open(url: string) {
    supportError = null;
    try {
      await openUrl(url);
    } catch (e) {
      supportError = String(e instanceof Error ? e.message : e);
    }
  }
</script>

<div class="overview ps-enter">
  {#if prologue && !prologue.complete}
    <div class="ps-section">Prologue</div>
    <div
      class="segments"
      class:pending
      role="progressbar"
      aria-label="Prologue progress"
      aria-valuemin="0"
      aria-valuemax={prologue.total}
      aria-valuenow={prologue.done}
      aria-valuetext="{prologue.done} of {prologue.total} steps done"
    >
      {#each { length: prologue.total } as _, i (i)}
        <span class="segment" class:on={i < prologue.done}></span>
      {/each}
    </div>
    <Row
      label="View Story"
      description="{prologue.started ? 'Next' : 'Starts with'}: {prologue.next ?? '—'}"
      value="{prologue.done} of {prologue.total}"
      chevron
      onclick={() => go("profile", "story")}
    >
      {#snippet icon()}<IconFlag3 size={22} stroke={1.6} />{/snippet}
    </Row>
  {/if}

  {#if last}
    <div class="ps-section">{last.title}</div>
    <InfoRow label={last.state}>
      <span class="state">
        {#if last.dot}<span class="dot" style="background: {dots[last.dot]}" aria-hidden="true"
          ></span>{/if}
        {last.when ?? ""}
      </span>
    </InfoRow>
    {#if last.warnings}
      <Row
        label="View Logs"
        description="The server logged {last.warnings === 1
          ? 'a warning'
          : 'warnings'} in this session. The logs say what happened."
        value="{formatCount(last.warnings)} {last.warnings === 1 ? 'warning' : 'warnings'}"
        chevron
        onclick={() => go("logs")}
      >
        {#snippet icon()}<IconAlertTriangle size={22} stroke={1.6} class="warn" />{/snippet}
      </Row>
    {/if}
    {#if last.message}
      <div class="ps-section">Messages</div>
      <div class="block message" use:passive>
        <span class="badge" aria-hidden="true"><Mark height={14} /></span>
        <span class="body">
          <span class="from"
            >Afterhours{#if last.when}<span class="when">{last.when}</span>{/if}</span
          >
          <span>{last.message}</span>
        </span>
      </div>
    {/if}
  {:else}
    <div class="ps-section">Last session</div>
    <Notice>No sessions yet. Press Play to start one.</Notice>
  {/if}

  {#if support.length > 0}
    <div class="ps-section">Support the project</div>
    <Notice>Afterhours is free. If it keeps your garage open, you can chip in.</Notice>
    {#each support as link (link.key)}
      <Row label={link.short} description={link.about} chevron onclick={() => open(link.url)}>
        {#snippet icon()}<IconBrandPatreon size={22} stroke={1.6} />{/snippet}
      </Row>
    {/each}
    <Row
      label="Hide for Now"
      description="Hides this line. It comes back in two weeks at the earliest."
      onclick={() => launcher.dismissNudge()}
    >
      {#snippet icon()}<IconX size={20} stroke={1.8} />{/snippet}
    </Row>
    {#if supportError}<Notice kind="warn">{supportError}</Notice>{/if}
  {/if}
</div>

<style>
  .overview {
    flex: 1 1 auto;
    min-height: 0;
    overflow: auto;
    padding-bottom: 32px;
    color: var(--ps-text);
  }
  .segments {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 6px;
    margin: 4px 18px 6px;
  }
  .segment {
    height: 6px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.12);
  }
  .segment.on {
    background: var(--crew);
  }
  .pending .segment.on {
    background: repeating-linear-gradient(
      135deg,
      var(--crew) 0 4px,
      rgba(61, 214, 140, 0.45) 4px 8px
    );
  }
  .state {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
  .overview :global(.warn) {
    color: var(--build);
  }
  .block {
    margin: 8px 18px;
    padding: 14px 16px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    color: var(--ps-soft);
    font-size: 15px;
    line-height: 1.5;
  }
  .message {
    display: flex;
    gap: 14px;
  }
  .badge {
    flex: 0 0 auto;
    width: 34px;
    height: 34px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.08);
    display: grid;
    place-items: center;
  }
  .body {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .from {
    display: flex;
    align-items: baseline;
    gap: 8px;
    color: var(--ps-text);
    font-size: 16px;
  }
  .when {
    font-size: 13px;
    color: var(--ps-dim);
  }
</style>
