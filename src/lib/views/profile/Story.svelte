<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import IconArchive from "@tabler/icons-svelte/icons/archive";
  import IconCar from "@tabler/icons-svelte/icons/car";
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import IconDeviceFloppy from "@tabler/icons-svelte/icons/device-floppy";
  import IconEye from "@tabler/icons-svelte/icons/eye";
  import garage from "$lib/../assets/backdrops/garage-home.jpg";
  import CarImage from "$lib/components/CarImage.svelte";
  import Button from "$lib/console/Button.svelte";
  import ChoiceCards from "$lib/console/ChoiceCards.svelte";
  import Dialog from "$lib/console/Dialog.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Toast from "$lib/console/Toast.svelte";
  import { items as navItems } from "$lib/console/focus";
  import { featureReady, hasCapability } from "$lib/state/capabilities";
  import { carPicture } from "$lib/state/carimages";
  import { carName } from "$lib/state/cars";
  import { isLive } from "$lib/state/launchbar";
  import { staggerDelay } from "$lib/state/motion";
  import { current, records } from "$lib/state/records.svelte";
  import { viaApi } from "$lib/state/server";
  import { session } from "$lib/state/session.svelte";
  import { newlyDone, previewMarks, storyStops, storySummary } from "$lib/state/story";
  import { followStory } from "$lib/state/story-follow.svelte";
  import { StoryEditor, type StoryEdit } from "$lib/state/story-editor";
  import { StoryPad, type StoryPadAction } from "$lib/state/story-gamepad";
  import { listText } from "$lib/state/upcoming";
  import type { StoryReport } from "$lib/api/types";

  // Profile › Story (canvas row K), in the console kit. One stop per intro
  // objective, then Prologue complete, the square save mark. Green is
  // played, dashed peach is set in the launcher, the archive mark is
  // complete in an older save; your car in blue is where the save is. Each
  // stop is an item the highlight moves over; Cross on one only previews:
  // the server answers with the exact change, Apply asks again in a dialog,
  // then asks the server to make that change. Cancel (or Circle) goes back.
  // While a game runs, the window reads the story again every few seconds
  // (src/lib/state/story-live.ts) and newly finished steps fill in. The
  // prologue keeps nothing until it is complete, so while it is under way in
  // a running game the line between finished steps is striped (canvas L5).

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

  function choose(index: number) {
    if (applying || index < 0 || index >= stops.length) return;
    selected = index;
    restarting = index === 0 && hasCapability(session.info?.server, "story-restart");
    const stop = stops[index];
    if (stop) editor.select(stop.id, null, null, restarting);
  }
  function cancel() {
    if (applying) return;
    confirming = false;
    editor.cancel();
    selected = saved;
    restarting = false;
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

  // A controller, as on the console: its directional buttons and Circle
  // reach the focus engine as the arrow keys and Escape, so the highlight
  // moves over the same items as with the keyboard and stays inside an open
  // dialog; Cross presses the highlighted item. StoryPad makes every button
  // edge-triggered and drops ambiguous presses, so connecting a controller,
  // returning to the window or holding Cross never applies a preview.
  const PAD_KEYS: Record<Exclude<StoryPadAction, "activate">, string> = {
    previous: "ArrowLeft",
    next: "ArrowRight",
    up: "ArrowUp",
    down: "ArrowDown",
    cancel: "Escape",
  };
  function controller(node: HTMLElement) {
    const pad = new StoryPad();
    let frame = 0;
    const poll = () => {
      const connected =
        [...(navigator.getGamepads?.() ?? [])].find(
          (p) => p?.connected && p.mapping === "standard",
        ) ?? null;
      const active =
        node.isConnected && document.visibilityState === "visible" && document.hasFocus();
      for (const action of pad.read(connected, active)) {
        const focused = document.activeElement;
        if (action === "activate") {
          if (focused instanceof HTMLElement && navItems().includes(focused)) focused.click();
          continue;
        }
        const target =
          focused instanceof HTMLElement && focused !== document.body ? focused : window;
        target.dispatchEvent(
          new KeyboardEvent("keydown", { key: PAD_KEYS[action], bubbles: true, cancelable: true }),
        );
      }
      frame = requestAnimationFrame(poll);
    };
    frame = requestAnimationFrame(poll);
    const keydown = circle(node);
    window.addEventListener("keydown", keydown, true);
    return {
      destroy() {
        cancelAnimationFrame(frame);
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

  function tag(index: number): { text: string; quiet: boolean } | null {
    if (!previewing) return null;
    if (index === selected) return { text: "Preview", quiet: false };
    if (index !== saved) return null;
    return { text: "Saved", quiet: true };
  }

  // What a screen reader says for a stop: its name, state and any preview mark.
  function stopName(index: number): string {
    const stop = stops[index];
    if (!stop) return "";
    const mark = marks[index] ?? null;
    const parts = [stop.label, stop.saved ? "your saved position" : stop.word];
    if (mark === "will-complete") parts.push("marked done by this preview");
    if (mark === "will-reopen") parts.push("opened again by this preview");
    if (previewing && index === selected) parts.push("previewing");
    return parts.join(", ");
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

<div class="story ps-enter" use:controller>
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
      <div class="banner">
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
      <span>Prologue</span>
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

    <div
      class="track"
      class:pending
      class:busy={applying}
      style="--count: {stops.length}"
      role="group"
      aria-label="Story position"
    >
      {#each stops as stop, i (stop.id)}
        {@const mark = marks[i] ?? null}
        {@const label = tag(i)}
        <button
          type="button"
          class="stop ps-hl {stop.kind}"
          class:end={stop.terminal}
          class:picked={i === selected}
          class:fresh={justDone.includes(stop.id)}
          class:will={mark === "will-complete"}
          class:reopen={mark === "will-reopen"}
          data-nav
          aria-current={stop.saved ? "step" : undefined}
          aria-label={stopName(i)}
          onclick={() => choose(i)}
        >
          {#if i < stops.length - 1}
            <span class="line" aria-hidden="true"
              ><span
                class="fill grow-x"
                class:on={stop.done || mark === "will-complete"}
                style="--grow-delay: {120 + staggerDelay(i, 40)}ms"
              ></span></span
            >
          {/if}
          {#if label}
            {#key label.text}
              <span class="tag" class:quiet={label.quiet} aria-hidden="true">{label.text}</span>
            {/key}
          {/if}
          <span class="marker" aria-hidden="true">
            {#if stop.terminal}<IconDeviceFloppy size={16} stroke={2} />
            {:else if stop.done}
              {#if stop.kind === "kept"}<IconArchive size={14} stroke={2} />{:else}<IconCheck
                  size={14}
                  stroke={3}
                />{/if}
            {:else if stop.saved}<IconCar size={20} stroke={2} />
            {:else}{i + 1}{/if}
          </span>
          <span class="name" aria-hidden="true">{stop.label}</span>
          {#if !mark && (stop.kind === "set" || stop.kind === "kept")}
            <span class="word" aria-hidden="true">{stop.word}</span>
          {/if}
        </button>
      {/each}
    </div>

    {#if stops.some((s) => s.kind === "set" || s.kind === "kept")}
      <div class="key" aria-label="Key">
        <span><span class="mini played" aria-hidden="true"></span>Played</span>
        <span><span class="mini set" aria-hidden="true"></span>Set in launcher</span>
        <span><IconArchive size={16} stroke={1.8} aria-hidden="true" />From an older save</span>
      </div>
    {/if}

    <Notice
      >{live
        ? "Following your game live. Steps fill in here within seconds as you finish them in the game. Restart and skip come back once the game is closed."
        : "Read from your save. It updates when a session ends. Pick a step to preview what changes; nothing is saved until you apply."}</Notice
    >

    <div class="ps-section">{previewing ? "Preview" : "Where you are"}</div>
    <div class="detail" class:previewing aria-live="polite">
      {#if previewing && chosen}
        <span class="caption eyebrow-line"
          ><IconEye size={16} stroke={1.6} aria-hidden="true" />Preview only · your save has not
          changed</span
        >
        <span class="detail-title">{restarting ? "Restart the whole story" : chosen.label}</span>
      {:else if chosen}
        <span class="caption">{stepLine(selected)}</span>
        <span class="detail-title">{chosen.label}</span>
        {#if savedText()}<span class="soft">{savedText()}</span>{/if}
      {/if}
    </div>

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

  /* The track: one highlightable stop per step. */
  .track {
    display: grid;
    grid-template-columns: repeat(var(--count), minmax(0, 1fr));
    align-items: stretch;
    margin: 4px 18px 0;
  }
  .stop {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 36px 4px 12px;
    border-radius: var(--ps-radius);
    background: transparent;
    color: var(--ps-text);
    text-align: center;
  }
  .busy .stop {
    cursor: default;
  }
  .line {
    position: absolute;
    top: 49px;
    left: 50%;
    width: 100%;
    height: 3px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.14);
    overflow: hidden;
    pointer-events: none;
  }
  .fill {
    position: absolute;
    inset: 0;
    transform-origin: left center;
    transform: scaleX(0);
    transition: transform var(--motion-slow) var(--ease-out);
  }
  .fill.on {
    transform: scaleX(1);
  }
  .fill:not(.on) {
    animation: none;
  }
  .played .fill {
    background: var(--crew);
  }
  .set .fill,
  .will .fill {
    background: repeating-linear-gradient(90deg, var(--peach) 0 6px, transparent 6px 12px);
  }
  .kept .fill {
    background: var(--ps-soft);
  }
  .marker {
    position: relative;
    z-index: 1;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: #26282e;
    border: 2px solid rgba(255, 255, 255, 0.2);
    color: var(--ps-soft);
    font-size: 13px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    transition:
      transform 200ms var(--ps-spring),
      background-color var(--motion-slow) var(--ease-out),
      border-color var(--motion-slow) var(--ease-out);
  }
  .stop:focus .marker {
    transform: scale(1.1);
  }
  .played .marker {
    background: var(--crew);
    border-color: var(--crew);
    color: var(--on-ink);
  }
  .set .marker,
  .will .marker {
    border-color: var(--peach);
    border-style: dashed;
    color: var(--peach);
  }
  .kept .marker {
    border-color: var(--ps-soft);
    color: var(--ps-text);
  }
  /* Where the save is: your car, a blue pill on the track (canvas M3). */
  .here .marker {
    width: 44px;
    height: 30px;
    margin-top: -1px;
    border: 0;
    border-radius: 999px;
    background: var(--speed);
    color: #08182b;
  }
  /* Prologue complete: the square mark where the prologue is kept. */
  .end .marker {
    width: 34px;
    height: 34px;
    margin-top: -3px;
    border-radius: 10px;
  }
  .reopen .marker {
    opacity: 0.55;
  }
  /* The stop a preview is for (or the saved one): a white ring. */
  .picked .marker {
    outline: 2px solid var(--ps-text);
    outline-offset: 3px;
  }
  .picked.here .marker {
    outline-color: transparent;
  }
  /* Finished in this sitting, not kept yet (canvas L5). */
  .pending .played .fill {
    background: repeating-linear-gradient(
      90deg,
      var(--crew) 0 6px,
      rgba(61, 214, 140, 0.35) 6px 10px
    );
  }
  .pending .end .marker {
    border-color: var(--crew);
    color: var(--crew);
  }
  .fresh .marker {
    animation: arrive var(--motion-slow) var(--ease-out) both;
  }
  @keyframes arrive {
    from {
      transform: scale(0.7);
    }
    to {
      transform: scale(1);
    }
  }
  .name {
    font-size: 14px;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .ahead .name {
    color: var(--ps-soft);
  }
  .stop:focus .name {
    color: var(--ps-text);
  }
  .word {
    font-size: 13px;
    line-height: 1.3;
    color: var(--ps-soft);
  }
  .set .word {
    color: var(--peach);
  }
  .tag {
    position: absolute;
    top: 6px;
    left: 50%;
    translate: -50% 0;
    height: 22px;
    padding: 0 10px;
    border-radius: 999px;
    background: var(--ps-text);
    color: #111;
    font-size: 12px;
    font-weight: 600;
    line-height: 22px;
    white-space: nowrap;
    animation: ps-pop 200ms var(--ps-ease);
  }
  .tag.quiet {
    background: rgba(255, 255, 255, 0.1);
    color: var(--ps-text);
  }

  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    margin: 6px 18px 0;
    font-size: 13px;
    color: var(--ps-soft);
  }
  .key > span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .mini {
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border-radius: 50%;
  }
  .mini.played {
    background: var(--crew);
  }
  .mini.set {
    border: 2px dashed var(--peach);
  }

  /* The selected stop: the saved one, or what a preview would change. */
  .detail {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 8px 18px;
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
