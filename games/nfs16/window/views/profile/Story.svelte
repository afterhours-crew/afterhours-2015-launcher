<script lang="ts">
  import { passive } from "$lib/console/passive";
  import { highlight } from "$lib/console/focus";
  import { onDestroy, tick, untrack } from "svelte";
  import IconEye from "@tabler/icons-svelte/icons/eye";
  import garage from "../../assets/garage-home.jpg";
  import CarImage from "../../components/CarImage.svelte";
  import Button from "$lib/console/Button.svelte";
  import ChoiceCards from "$lib/console/ChoiceCards.svelte";
  import Dialog from "$lib/console/Dialog.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Timeline from "$lib/console/Timeline.svelte";
  import Row from "$lib/console/Row.svelte";
  import Toast from "$lib/console/Toast.svelte";
  import { featureReady, hasCapability } from "../../state/capabilities";
  import { carPicture } from "../../state/carimages";
  import { carName } from "../../state/cars";
  import { isLive } from "../../state/launchbar";
  import { current, records } from "../../state/records.svelte";
  import { viaApi } from "../../state/server";
  import { session } from "../../state/session.svelte";
  import { newlyDone, previewMarks, storyStops, storySummary } from "../../state/story";
  import { followStory } from "../../state/story-follow.svelte";
  import { StoryEditor, type StoryEdit } from "../../state/story-editor";
  import { listText } from "$lib/state/upcoming";
  import type { StoryReport } from "../../api/types";

  // Browsing is local. Only the explicit preview and confirmation reach the editor.
  // Moving across tabs keeps the highlight in the tab strip.
  const focusCheckpoint = !document.activeElement?.closest('[role="tablist"]');
  let ready = $derived(featureReady(session.info?.server, "story"));
  let load = $derived(records.story);
  let story = $derived(current(load));
  let stops = $derived(story ? storyStops(story) : []);
  let summary = $derived(story ? storySummary(story) : null);
  let saved = $derived(
    Math.max(
      0,
      stops.findIndex((s) => s.saved),
    ),
  );
  let selected = $state(0);
  let inspectedId = $state<string | null>(null);
  let inspected = $derived(stops.find((stop) => stop.id === inspectedId) ?? stops[saved]);
  let chosen = $derived(stops[selected]);
  let restarting = $state(false);
  let previewing = $derived(stops.length > 0 && (restarting || selected !== saved));
  let edit = $state<StoryEdit>({ kind: "idle" });
  // While a picked first car is checked again, the last preview stays in view.
  let preview = $derived(
    edit.kind === "ready" || edit.kind === "applying"
      ? edit.preview
      : edit.kind === "loading"
        ? edit.last
        : null,
  );
  let starters = $derived(preview?.starters ?? []);
  let picked = $derived(edit.kind === "loading" ? edit.starter : (preview?.starter ?? null));
  let pickedName = $derived(starters.find((c) => c.id === picked)?.name ?? null);
  let marks = $derived(preview ? previewMarks(stops, preview.completes, preview.reopens) : []);

  let profile = $derived(current(records.profile));
  let car = $derived(profile?.cars?.find((c) => c.location === "active") ?? null);
  let picture = $derived(
    car && profile
      ? carPicture(
          car.image,
          "large",
          featureReady(session.info?.server, "car-images"),
          profile.car_images,
          viaApi(session.settings),
        )
      : null,
  );
  // A save that has been read and has no car yet: the prologue gives the first one.
  let noCar = $derived(profile?.cars != null && car === null);

  let live = $derived(isLive(session.status?.state) && session.status?.game_running === true);
  // Finished this sitting but not kept yet: the prologue saves only at its end.
  let pending = $derived(live && summary !== null && summary.started && !summary.complete);

  const scope = () =>
    JSON.stringify([session.settings.data_dir, session.settings.server?.url ?? null]);
  const editor = new StoryEditor(
    {
      preview: (account, target, starter, restart) =>
        records.previewStory(account, target, starter, restart),
      apply: (preview) => records.applyStory(preview),
    },
    () => ({
      scope: scope(),
      story,
      fresh: load.kind === "ready",
      canPreview: hasCapability(session.info?.server, "story-preview"),
      canRestart: hasCapability(session.info?.server, "story-restart"),
    }),
    (value) => (edit = value),
    (account) => records.refreshAfterStory(account),
  );
  let applying = $derived(edit.kind === "applying");
  let canApply = $derived(edit.kind === "ready" && editor.canApply);
  // Apply asks once more in a dialog; the editor checks the save's
  // generation again when the change is sent.
  let confirming = $state(false);

  let page: HTMLElement;
  function focusAfterRender(selector: string) {
    void tick().then(() => highlight(page?.querySelector<HTMLElement>(selector)));
  }

  function choose(index: number) {
    if (applying || index < 0 || index >= stops.length) return;
    selected = index;
    inspectedId = stops[index]!.id;
    restarting = index === 0 && hasCapability(session.info?.server, "story-restart");
    const stop = stops[index];
    if (stop) editor.select(stop.id, null, null, restarting);
    if (previewing) focusAfterRender(".buttons button");
  }
  function cancel() {
    if (applying) return;
    confirming = false;
    editor.cancel();
    selected = saved;
    inspectedId = null;
    restarting = false;
    focusAfterRender('[aria-current="step"]');
  }
  function confirm() {
    confirming = false;
    if (canApply) void editor.apply();
  }

  // A change that can no longer be applied (a new save generation, another
  // preview, the game started) closes the question.
  $effect(() => {
    if (confirming && !canApply) confirming = false;
  });

  // Steps a live read found finished: they fill in, and a notification says so.
  let justDone = $state<string[]>([]);
  let finished = $state<string | null>(null);
  let previous: StoryReport | null = null;
  let clearDone: ReturnType<typeof setTimeout> | undefined;

  followStory();
  onDestroy(() => {
    editor.cancel();
    clearTimeout(clearDone);
  });

  $effect(() => {
    const selectedScope = scope();
    if (ready && selectedScope) untrack(() => void records.loadStory());
  });
  $effect(() => {
    // A new saved generation replaces the preview. Moving the highlight never writes.
    const generation = story?.generation;
    const account = story?.account_id;
    const selectedScope = scope();
    if (generation !== undefined && account && selectedScope)
      untrack(() => {
        selected = saved;
        inspectedId = null;
        restarting = false;
        editor.cancel();
      });
  });
  $effect(() => {
    const next = story;
    if (!next) return;
    untrack(() => {
      const done = newlyDone(previous, next);
      previous = next;
      if (done.length === 0) return;
      justDone = done;
      const last = next.checkpoints.find((p) => p.id === done.at(-1));
      finished = last ? `${last.label} done` : null;
      clearTimeout(clearDone);
      clearDone = setTimeout(() => {
        justDone = [];
        finished = null;
      }, 4000);
    });
  });

  // Circle while a preview shows cancels the preview before it leaves the
  // page, wherever on the page the highlight is. It runs before the focus
  // engine (capture) and is consumed (preventDefault), so the engine skips
  // it. In an overlay (the dialog, a popup) the overlay's own Circle wins.
  function circle(page: HTMLElement) {
    return (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        !!target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if (event.key !== "Escape" && (event.key !== "Backspace" || typing)) return;
      if (confirming || !previewing) return;
      const focused = document.activeElement as HTMLElement | null;
      const overlay = focused?.closest("[data-nav-scope]");
      if (overlay && overlay !== page.closest("[data-nav-scope]")) return;
      event.preventDefault();
      cancel();
    };
  }

  // Circle while a preview shows cancels it (circle, above). A controller
  // reaches this page as the keys do (console/input.svelte.ts).
  function controller(node: HTMLElement) {
    const keydown = circle(node);
    window.addEventListener("keydown", keydown, true);
    return {
      destroy() {
        window.removeEventListener("keydown", keydown, true);
      },
    };
  }

  // The banner says where things stand, or what the preview would do.
  let banner = $derived.by(() => {
    if (!summary || !chosen) return null;
    const carLine = car ? `In your ${carName(car)}` : null;
    if (previewing) {
      const skip = chosen.terminal && !summary.complete;
      return {
        tone: "var(--peach)",
        eyebrow: "Preview · not saved yet",
        title: restarting
          ? "Restart the whole story"
          : skip
            ? "Skip the prologue"
            : `Preview: ${chosen.label}`,
        line: restarting
          ? "Start a fresh career from the opening scene."
          : skip
            ? "Go straight to the garage and free roam."
            : carLine,
      };
    }
    if (summary.complete)
      return {
        tone: "var(--status-ready)",
        eyebrow: "Prologue complete",
        title: "Ventura Bay is open",
        line: carLine,
      };
    if (!summary.started)
      return {
        tone: "var(--status-info)",
        eyebrow: "Prologue · not started",
        title: "Your story starts tonight",
        line: "Press Play to begin with the game's opening scene.",
      };
    return {
      tone: "var(--status-ready)",
      eyebrow: `${live ? "In game · prologue" : "Prologue"} · ${summary.done} of ${summary.total} done`,
      title: `Next: ${summary.next}`,
      line: carLine,
    };
  });

  function status(index: number) {
    const stop = stops[index]!;
    if (marks[index] === "will-complete") return "Will complete";
    if (marks[index] === "will-reopen") return "Will reopen";
    if (stop.saved) return pending ? "In game" : "Saved position";
    if (justDone.includes(stop.id)) return "Just finished";
    return stop.word;
  }

  function stepLine(index: number): string {
    const stop = stops[index];
    if (!stop || !summary) return "";
    const where = pending ? "where the game is now" : "your saved position";
    if (stop.terminal) return where[0]!.toUpperCase() + where.slice(1);
    return `Step ${index + 1} of ${summary.total} · ${where}`;
  }

  function savedText(): string {
    if (!summary || !chosen) return "";
    if (summary.complete) {
      if (summary.how === "set")
        return "You skipped the prologue here, so its races were not played.";
      if (summary.how === "kept")
        return "Your save finished the prologue before Afterhours kept a record of how.";
      return "You played the prologue through. The rest of the story is open in the game.";
    }
    if (!summary.started)
      return "Press Play to start with the game's opening scene. You choose your first car along the way.";
    return "";
  }

  let doneLine = $derived(
    preview && preview.completes.length
      ? `${listText(preview.completes.map((p) => p.label))}${pickedName ? `, and puts the ${pickedName} in garage slot 0` : ""}`
      : null,
  );
  let reopenLine = $derived(
    preview && preview.reopens.length ? listText(preview.reopens.map((p) => p.label)) : null,
  );
  // What the dialog asks about, in sentences.
  let question = $derived(
    [
      restarting
        ? "All career progress returns to a fresh save, including progress after the prologue. Settings and saved designs stay."
        : `Your story moves to ${chosen?.label ?? "the step you picked"}.`,
      !restarting && doneLine ? `Marks as done: ${doneLine}.` : null,
      !restarting && reopenLine ? `Opens again: ${reopenLine}.` : null,
      "Your save is backed up first.",
    ]
      .filter(Boolean)
      .join(" "),
  );
</script>

<div class="story ps-enter" bind:this={page} use:controller>
  {#if !ready}
    <Notice
      >Coming in a future update: your prologue progress and a timeline for replaying or skipping
      it.</Notice
    >
  {:else if !story}
    {#if load.kind === "error"}
      <Notice kind="warn">Could not read your story: {load.message}</Notice>
      <Row label="Try Again" onclick={() => records.loadStory()} />
    {:else}
      <Notice>Reading your story…</Notice>
    {/if}
  {:else}
    {#if banner}
      <div class="banner" use:passive>
        {#if picture && car}
          <CarImage {picture} alt={carName(car)} ratio="11 / 2" icon={36} radius="0" />
        {:else}
          <span class="art" style="background-image: url({garage})" aria-hidden="true"></span>
        {/if}
        <span class="shade" aria-hidden="true"></span>
        {#key banner.title}
          <div class="banner-text">
            <span class="eyebrow"
              ><span class="dot" style="background: {banner.tone}" aria-hidden="true"
              ></span>{banner.eyebrow}</span
            >
            <span class="banner-title">{banner.title}</span>
            {#if banner.line}<span class="banner-line">{banner.line}</span>{/if}
          </div>
        {/key}
      </div>
    {/if}

    {#if load.kind === "error"}
      <Notice kind="warn">Showing the last read. {load.message}</Notice>
    {/if}

    <div class="ps-section heading">
      <span>Prologue{summary?.percent != null ? ` · ${summary.percent}%` : ""}</span>
      <span class="status">
        {#if live}<span class="live"><span class="dot" aria-hidden="true"></span>Live</span>{/if}
        {#if summary}
          <span
            ><span
              class="dot"
              style="background: {summary.complete || summary.started
                ? 'var(--status-ready)'
                : 'var(--status-info)'}"
              aria-hidden="true"
            ></span>{summary.complete
              ? "Complete"
              : summary.started
                ? `${summary.done} of ${summary.total} done`
                : "Not started"}</span
          >
        {/if}
      </span>
    </div>

    {#if inspected}
      <div class="objectives">
        <Timeline
          label="Story checkpoints"
          selected={inspected.id}
          items={stops.map((stop, i) => ({
            id: stop.id,
            label: stop.label,
            current: stop.saved,
            done: stop.done,
            status: status(i),
          }))}
          focusOnOpen={focusCheckpoint}
          disabled={previewing || applying}
          oninspect={(id) => (inspectedId = id)}
        />
        <div class="detail" class:previewing aria-live="polite">
          {#if previewing && chosen}
            <span class="caption eyebrow-line"><IconEye size={16} aria-hidden="true" />Preview</span
            >
            <span class="detail-title">{restarting ? "Restart the whole story" : chosen.label}</span
            >
          {:else}
            <span class="caption"
              >{inspected.saved ? stepLine(inspected.index) : inspected.word}</span
            >
            <span class="detail-title">{inspected.label}</span>
            {#if inspected.saved && savedText()}<span class="soft">{savedText()}</span>{/if}
            {#if !inspected.saved && !live && hasCapability(session.info?.server, "story-preview")}
              <Button label="Preview change" onclick={() => inspected && choose(inspected.index)} />
            {/if}
          {/if}
        </div>
      </div>
    {/if}
    {#if pending}<Notice>Following your game live. The prologue saves when you finish it.</Notice
      >{/if}

    {#if previewing && chosen}
      {#if restarting}
        <Notice kind="warn"
          >Resets all career progress, including progress after the prologue. Your cars, parts,
          money, REP, unlocks, challenges and race records return to a fresh save. Settings and
          saved designs stay. A verified backup is made before anything changes.</Notice
        >
      {/if}
      {#if edit.kind === "loading" && !preview}
        <Notice>Checking this change with your server…</Notice>
      {:else if preview}
        {#if starters.length}
          <div class="ps-section">Choose your first car</div>
          <p class="lead">
            The prologue normally gives you this choice. Skipping it, you pick here.
          </p>
          <div class="cars">
            <ChoiceCards
              label="Choose your first car"
              options={starters.map((starter) => ({
                value: starter.id,
                label: starter.name ?? "Unnamed car",
                details: ["Goes in garage slot 0 when you apply."],
              }))}
              bind:value={() => picked ?? "", (id) => editor.pickStarter(id)}
            >
              {#snippet icon(id)}
                {@const starter = starters.find((s) => s.id === id)}
                <CarImage
                  picture={starter
                    ? carPicture(
                        starter.image,
                        "large",
                        featureReady(session.info?.server, "car-images"),
                        preview?.car_images ?? null,
                      )
                    : null}
                  alt={starter?.name ?? "First car"}
                  ratio="16 / 9"
                  width="200px"
                  icon={28}
                  radius="var(--ps-radius)"
                />
              {/snippet}
            </ChoiceCards>
          </div>
          {#if edit.kind === "loading"}
            <Notice>Checking your pick with your server…</Notice>
          {/if}
        {/if}
        <div class="ps-section">What changes</div>
        {#if doneLine}<InfoRow label="Marks as Done" value={doneLine} stack />{/if}
        {#if reopenLine}<InfoRow label="Opens Again" value={reopenLine} stack />{/if}
        <InfoRow label="Backup" value="Backs up your save before the change." />
        {#each preview.reasons as reason (reason)}<Notice>{reason}</Notice>{/each}
      {:else if edit.kind === "error"}
        <Notice kind="warn">{edit.message}</Notice>
      {/if}
      {#if story.session_running}
        <Notice>Close the game and stop the server before changing story progress.</Notice>
      {/if}
      <div class="buttons">
        <Button label="Cancel" disabled={applying} onclick={cancel} />
        <!-- Stays enabled while applying so the highlight can return to it. -->
        <Button
          label={applying ? "Applying…" : restarting ? "Back Up and Restart Story" : "Apply"}
          wide={restarting}
          disabled={!canApply && !applying}
          onclick={() => {
            if (canApply) confirming = true;
          }}
        />
      </div>
    {:else if edit.kind === "applied"}
      <Notice kind="done">Story progress updated. Backed up first: {edit.result.backup.id}</Notice>
    {/if}

    <div class="ps-section">Actions</div>
    <!-- Restart and skip change the save, which needs the game closed. -->
    {#if !live}
      {#if hasCapability(session.info?.server, "story-restart")}
        <Row
          label="Restart Story"
          description="Start a fresh career from the opening scene. You see exactly what changes before anything is saved."
          disabled={applying}
          onclick={() => choose(0)}
        />
      {/if}
      {#if !summary?.complete}
        <Row
          label="Skip Prologue"
          description="Go straight to the garage and free roam. You see exactly what changes before anything is saved."
          disabled={applying}
          onclick={() => choose(stops.length - 1)}
        />
      {/if}
    {/if}
    <Row
      label="Read Again From Your Save"
      disabled={applying}
      onclick={() => {
        editor.cancel();
        void records.loadStory();
      }}
    />

    {#if summary?.complete}
      <div class="ps-section">Main story</div>
      <Row label="Story Objectives" value="Coming in a future update" disabled />
      <Notice
        >The story objectives that open after the prologue will be listed here, with what's done and
        what's next.</Notice
      >
    {/if}

    <div class="ps-section">Your progress</div>
    {#if records.profile.kind === "error"}
      <Notice kind="warn">Could not refresh your car and profile. {records.profile.message}</Notice>
      <Row label="Try Again" onclick={() => records.loadProfile()} />
    {/if}
    {#if car}
      <InfoRow label="Current Car" value={carName(car)} />
    {:else if noCar}
      <InfoRow label="Current Car" value="No car yet. You pick your first one in the prologue." />
    {/if}
    {#if profile?.reputation?.level != null}
      <InfoRow label="REP Level" value={String(profile.reputation.level)} />
    {/if}
    <InfoRow
      label="Main Story"
      value={summary?.complete ? "Open in the game" : "Opens after the prologue"}
    />

    <Notice>Coming in a future update: starting the game from a step you pick here.</Notice>
    {#each story.warnings as warning (warning)}
      <Notice>{warning}</Notice>
    {/each}
  {/if}
</div>

<!-- Overlays sit outside the page so its entry motion never moves them. -->
{#if finished}
  {#key finished}
    <Toast
      title={finished}
      text="Finished in your game just now."
      onGone={() => (finished = null)}
    />
  {/key}
{/if}
{#if confirming && preview}
  <Dialog
    title={restarting ? "Restart the whole story?" : "Apply this story change?"}
    onCancel={() => (confirming = false)}
    buttons={[
      { label: restarting ? "Back Up and Restart" : "Apply", action: confirm },
      { label: "Cancel", action: () => (confirming = false) },
    ]}
  >
    {question}
  </Dialog>
{/if}

<style>
  .story {
    width: 100%;
    display: flex;
    flex-direction: column;
    padding-bottom: 18px;
  }

  /* The banner: the active car's own picture, or the garage art. A flat
     block, as content that is not a control. */
  .banner {
    position: relative;
    aspect-ratio: 11 / 2;
    min-height: 140px;
    margin: 8px 18px;
    border-radius: var(--ps-radius);
    overflow: hidden;
    background: rgba(255, 255, 255, 0.04);
  }
  .banner :global(.box) {
    position: absolute !important;
    inset: 0;
    width: 100% !important;
    height: 100%;
  }
  .art {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: 46% 58%;
  }
  .shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      rgba(14, 12, 17, 0.92) 0%,
      rgba(14, 12, 17, 0.6) 45%,
      rgba(14, 12, 17, 0) 80%
    );
  }
  .banner-text {
    position: absolute;
    inset: 0;
    max-width: 62%;
    padding: 18px 22px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 4px;
    color: var(--ps-text);
    animation: ps-rise 260ms var(--ps-ease);
  }
  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: var(--ps-soft);
  }
  .banner-title {
    font-size: 26px;
    line-height: 1.2;
    font-weight: 500;
  }
  .banner-line {
    font-size: 15px;
    color: #d6d7db;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
    display: inline-block;
  }

  /* The section heading carries the live state and the progress. */
  .heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: 16px;
    font-variant-numeric: tabular-nums;
  }
  .status > span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .live {
    color: var(--crew);
  }
  .live .dot {
    background: var(--crew);
  }

  .objectives {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    gap: 20px;
    align-items: start;
    margin: 8px 18px;
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 14px 16px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    color: var(--ps-text);
  }
  .detail.previewing {
    box-shadow: inset 0 0 0 1px rgba(255, 154, 92, 0.45);
  }
  .caption {
    font-size: 13px;
    color: var(--ps-soft);
  }
  .eyebrow-line {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .detail-title {
    font-size: 20px;
    line-height: 1.3;
  }
  .soft {
    font-size: 15px;
    line-height: 1.45;
    color: var(--ps-soft);
  }
  .lead {
    margin: 0 18px 8px;
    font-size: 14px;
    line-height: 1.45;
    color: var(--ps-soft);
  }
  .cars {
    margin: 0 18px 8px;
  }
  .buttons {
    display: flex;
    gap: 14px;
    padding: 16px 18px 4px;
  }
</style>
