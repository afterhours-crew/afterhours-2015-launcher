<script lang="ts">
  import { passive } from "$lib/console/passive";
  import { untrack } from "svelte";
  import Button from "$lib/console/Button.svelte";
  import CheckRow from "$lib/console/CheckRow.svelte";
  import Dialog from "$lib/console/Dialog.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Select from "$lib/console/Select.svelte";
  import SwitchRow from "$lib/console/SwitchRow.svelte";
  import TextField from "$lib/console/TextField.svelte";
  import { formatBytes, formatCount, formatSaved } from "$lib/state/format";
  import {
    FILE_INFO,
    LEVEL_WORDS,
    areaCounts,
    fieldSummary,
    filterLines,
    groupRepeats,
    parseLog,
    type Grouped,
    type LevelFilter,
  } from "../../state/logs";
  import { logView } from "../../state/logview.svelte";
  import { copyablePath } from "../../state/privacy";
  import { records } from "../../state/records.svelte";
  import { session as app } from "../../state/session.svelte";

  // Log viewer (H8): one file of one session. Tracing logs are parsed into
  // rows (time, level, message), repeats grouped, and a picked row opens
  // with what it means and all its fields; other files show as text.
  /** Rows drawn at once; "Show more" adds this many again. */
  const PAGE = 1500;

  let shown = $derived(logView.session);
  let name = $derived(logView.file ?? "server.stderr.log");
  let file = $derived(logView.text.kind === "ready" ? logView.text.value : null);
  let info = $derived(FILE_INFO[name]);
  let tracing = $derived(name.endsWith(".stderr.log"));
  let parsed = $derived(file && tracing ? parseLog(file.text) : null);
  let areas = $derived(parsed ? areaCounts(parsed.lines) : []);
  let warnCount = $derived(parsed ? parsed.lines.filter((l) => l.level === "warn").length : 0);
  let errorCount = $derived(parsed ? parsed.lines.filter((l) => l.level === "error").length : 0);
  let levels = $derived([
    { value: "all" as const, label: "All" },
    { value: "warn" as const, label: `Warnings ${formatCount(warnCount)}` },
    { value: "error" as const, label: `Errors ${formatCount(errorCount)}` },
  ]);
  let when = $derived.by(() => {
    const utc = shown?.started_utc;
    if (!utc) return "Start unknown";
    const text = formatSaved(utc, new Date());
    return text.charAt(0).toUpperCase() + text.slice(1);
  });
  // The session's files, to switch between without going back.
  let fileOptions = $derived.by(() => {
    const names = shown?.files.map((f) => f.name) ?? [];
    if (!names.includes(name)) names.unshift(name);
    return names.map((n) => ({
      value: n,
      label: FILE_INFO[n] ? `${FILE_INFO[n].title} · ${n}` : n,
    }));
  });
  let facts = $derived(
    file
      ? `${formatBytes(file.bytes)}${parsed ? ` · ${formatCount(parsed.lines.length)} lines` : ""}${
          file.truncated || parsed?.cut ? " · only the start is shown" : ""
        }`
      : null,
  );
  let hidden = $state<string[]>([]);
  let query = $state("");
  let grouping = $state(true);
  let limit = $state(PAGE);
  let picked = $state<number | null>(null);
  let choosingAreas = $state(false);
  let note = $state<{ kind: "done" | "warn"; text: string } | null>(null);

  let visible = $derived<Grouped[]>(
    parsed
      ? (() => {
          const filtered = filterLines(parsed.lines, {
            level: logView.level,
            query,
            areas: hidden.length
              ? new Set(areas.map((a) => a.area).filter((a) => !hidden.includes(a)))
              : null,
          });
          return grouping ? groupRepeats(filtered) : filtered.map((line) => ({ line, count: 1 }));
        })()
      : [],
  );

  $effect(() => {
    // Open the server log when the viewer is reached without a file.
    if (shown && logView.file === null) untrack(() => void logView.open("server.stderr.log"));
  });

  function setArea(area: string, show: boolean) {
    hidden = show ? hidden.filter((a) => a !== area) : [...hidden, area];
  }

  function setLevel(level: LevelFilter) {
    logView.level = level;
    limit = PAGE;
  }

  function openFile(next: string) {
    picked = null;
    limit = PAGE;
    void logView.open(next);
  }

  async function copyPath() {
    if (!shown) return;
    note = null;
    try {
      const separator = shown.directory.includes("\\") ? "\\" : "/";
      // "Hide my user name" (Sessions › Report a problem) applies to every copy.
      const path = `${shown.directory}${separator}${name}`;
      await navigator.clipboard.writeText(copyablePath(path, app.privacy));
      note = {
        kind: "done",
        text: app.hideUserName ? "Path copied, user name hidden." : "Path copied.",
      };
    } catch {
      note = { kind: "warn", text: "Could not reach the clipboard." };
    }
  }

  async function openFolder() {
    if (!shown) return;
    note = null;
    try {
      await records.openSessionFolder(shown.id);
    } catch (e) {
      note = { kind: "warn", text: String(e instanceof Error ? e.message : e) };
    }
  }
</script>

{#if !shown}
  <Notice>No session to show. Press Play, and each session's files show up here.</Notice>
{:else}
  <div class="ps-section">{when} · {info?.title ?? name}</div>
  <Select
    label="File"
    description="{info?.about ?? 'A file the launcher does not describe yet.'}{tracing
      ? ' Times are UTC.'
      : ''} File: {name}."
    options={fileOptions}
    value={name}
    onchange={openFile}
  />
  {#if facts}<InfoRow label="Size" value={facts} />{/if}
  <Row label="Show in Folder" chevron onclick={openFolder} />
  <Row
    label="Copy Path"
    description={app.hideUserName
      ? "Your user name is hidden in the copied path (Hide My User Name, on Sessions)."
      : "The copied path shows your Windows user name. Hide My User Name on Sessions hides it."}
    onclick={copyPath}
  />
  {#if note}<Notice kind={note.kind}>{note.text}</Notice>{/if}

  {#if logView.text.kind === "error"}
    <Notice kind="warn">Could not open {name}: {logView.text.message}</Notice>
  {:else if logView.text.kind === "loading"}
    <Notice>Opening {name}…</Notice>
  {:else if file && parsed}
    <div class="ps-section">Filter</div>
    <Select label="Show" options={levels} value={logView.level} onchange={setLevel} />
    <TextField label="Search the Log" bind:value={query} placeholder="Type to search" />
    <SwitchRow
      label="Group Repeats"
      description="Lines that repeat one after another show once, with how many times they came."
      bind:checked={grouping}
    />
    {#if areas.length > 1}
      <!-- Areas are picked in a dialog, so the D-pad reaches them before the
           lines rather than after up to a page of them. -->
      <Row
        label="Areas"
        description="The parts of the server a line comes from. Untick one to hide its lines."
        value="{areas.length - hidden.length} of {areas.length} shown"
        chevron
        onclick={() => (choosingAreas = true)}
      />
    {/if}
    <div class="ps-section">
      Lines · {formatCount(Math.min(limit, visible.length))} of {formatCount(visible.length)}
    </div>
    <div class="block lines" role="list" aria-label="Log lines">
      {#each visible.slice(0, limit) as row (row.line.index)}
        {@const line = row.line}
        <div role="listitem" class="item" class:picked={picked === line.index}>
          <button
            type="button"
            class="line ps-hl"
            data-nav
            aria-expanded={picked === line.index}
            onclick={() => (picked = picked === line.index ? null : line.index)}
          >
            <span class="soft">{line.time?.slice(0, 8) ?? ""}</span>
            <span
              class="level"
              class:soft={line.level !== "warn" && line.level !== "error"}
              class:warn={line.level === "warn"}
              class:error={line.level === "error"}
            >
              {#if line.level === "warn" || line.level === "error"}<span
                  class="dot"
                  aria-hidden="true"
                ></span>{/if}{line.level ? LEVEL_WORDS[line.level] : ""}
            </span>
            <span class="message"
              >{line.message}{#if fieldSummary(line)}<span class="soft then">
                  {fieldSummary(line)}</span
                >{/if}</span
            >
            <span class="soft count">{row.count > 1 ? `× ${formatCount(row.count)}` : ""}</span>
          </button>
          {#if picked === line.index}
            <div class="fields">
              <span class="soft">area</span><span
                >{line.area}{line.target ? ` (${line.target})` : ""}</span
              >
              {#each line.fields as [key, value], i (`${key}-${i}`)}
                <span class="soft">{key}</span><span>{value}</span>
              {/each}
              <span class="soft">line</span><span>{formatCount(line.index + 1)}</span>
            </div>
          {/if}
        </div>
      {:else}
        <p class="empty">
          {parsed.lines.length === 0 ? "This file is empty." : "No lines match."}
        </p>
      {/each}
    </div>
    {#if visible.length > limit}
      <div class="buttons">
        <Button
          label="Show {formatCount(Math.min(PAGE, visible.length - limit))} More"
          onclick={() => (limit += PAGE)}
        />
      </div>
    {/if}
  {:else if file}
    {#if file.text.length === 0}
      <Notice>This file is empty.</Notice>
    {:else}
      <pre class="block raw" use:passive>{file.text}</pre>
    {/if}
  {/if}
{/if}

{#if choosingAreas}
  <Dialog
    title="Areas"
    buttons={[{ label: "Done", action: () => (choosingAreas = false) }]}
    onCancel={() => (choosingAreas = false)}
  >
    <div class="areas">
      {#each areas as area (area.area)}
        <CheckRow
          label="{area.area} · {formatCount(area.count)}"
          bind:checked={() => !hidden.includes(area.area), (show) => setArea(area.area, show)}
        />
      {/each}
    </div>
  </Dialog>
{/if}

<style>
  .areas {
    max-height: 340px;
    overflow: auto;
    margin: 0 -18px;
  }
  /* Content that is not a control: a flat block on the slate. */
  .block {
    margin: 8px 18px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    color: var(--ps-soft);
    font-family: var(--font-mono);
    font-size: 13px;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
    max-height: 440px;
    overflow: auto;
    user-select: text;
    -webkit-user-select: text;
  }
  .lines {
    padding: 6px;
  }
  .raw {
    padding: 14px 16px;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .item.picked {
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.05);
  }
  .line {
    width: 100%;
    display: grid;
    grid-template-columns: 64px 74px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: baseline;
    padding: 5px 10px;
    border-radius: var(--ps-radius);
    text-align: left;
    color: var(--ps-text);
    font: inherit;
    background: transparent;
    user-select: text;
    -webkit-user-select: text;
  }
  .item.picked .message {
    font-weight: 600;
  }
  .message {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .soft {
    color: var(--ps-soft);
  }
  .warn {
    color: #ffd772;
  }
  .error {
    color: #ff8a7a;
  }
  .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 6px;
    border-radius: 50%;
    background: currentColor;
  }
  .count {
    white-space: nowrap;
  }
  .fields {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 3px 14px;
    padding: 4px 10px 12px 160px;
    color: var(--ps-text);
    overflow-wrap: anywhere;
  }
  .empty {
    margin: 0;
    padding: 8px 10px;
    font-family: var(--font-ui);
    font-size: 15px;
  }
  .buttons {
    display: flex;
    gap: 14px;
    padding: 12px 18px 4px;
  }
</style>
