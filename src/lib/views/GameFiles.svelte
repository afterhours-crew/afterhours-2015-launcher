<script lang="ts">
  import { api, pickFolder } from "$lib/api/tauri";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Select from "$lib/console/Select.svelte";
  import { sampleMode } from "$lib/state/preview";
  import { router } from "$lib/state/router.svelte";
  import { servers } from "$lib/state/servers.svelte";
  import { session } from "$lib/state/session.svelte";

  // A game's files: where the game is, where its server keeps saves and
  // logs, and what closing does with a shared server. Changing the game
  // folder checks it at once. A launcher in the game folder uses that game
  // and offers no other; the folder is only read.
  let inFolder = $derived(session.info?.game_in_launcher_folder ?? null);
  let gameDir = $derived(inFolder ?? session.settings.game_dir);
  let dataDir = $derived(session.settings.data_dir ?? session.info?.data_dir ?? null);
  let note = $state<{ kind: "ready" | "warn"; text: string } | null>(null);
  let checking = $state(false);

  function failure(e: unknown): string {
    return String(e instanceof Error ? e.message : e);
  }

  async function check() {
    checking = true;
    note = null;
    try {
      const result = await api.runCheck();
      note =
        result.kind === "ok"
          ? { kind: "ready", text: "Supported build. Nothing was changed." }
          : { kind: "warn", text: result.message };
    } catch (e) {
      note = { kind: "warn", text: failure(e) };
    } finally {
      checking = false;
    }
  }

  async function changeGame() {
    const chosen = await pickFolder("Choose the Need for Speed (2015) folder");
    if (!chosen) return;
    await session.save({ game_dir: chosen });
    await session.refreshInfo();
    await check();
  }

  async function changeData() {
    const chosen = await pickFolder("Choose a data folder");
    if (!chosen) return;
    await session.save({ data_dir: chosen });
    await session.refreshInfo();
  }

  // Your servers, this PC's own and the ones on other PCs, are picked on
  // Server; what closing does with a shared server is remembered there
  // and changed here.
  let closeAction = $derived(servers.list.close_action);
  const closeOptions = [
    { value: "ask" as const, label: "Ask Me" },
    { value: "keep" as const, label: "Keep It Running" },
    { value: "stop" as const, label: "Stop It" },
  ];

  async function openData() {
    note = null;
    try {
      if (sampleMode) throw new Error("The browser preview cannot open folders.");
      await api.openFolder("data");
    } catch (e) {
      note = { kind: "warn", text: failure(e) };
    }
  }
</script>

<div class="ps-section">Game</div>
{#if inFolder}
  <Row
    label="Game Folder"
    description="The launcher sits in this game folder, so it uses the game it is in and changes nothing there. To use another install, run the launcher from somewhere else."
    value={gameDir}
  />
{:else}
  <Row
    label="Game Folder"
    description={gameDir ?? "Not chosen yet"}
    value={checking ? "Checking…" : "Change"}
    chevron
    disabled={checking}
    onclick={changeGame}
  />
{/if}
<Row
  label="Check Game Files"
  description="Makes sure the game is the supported build. Nothing is changed."
  disabled={checking}
  onclick={check}
/>

<div class="ps-section">Saves and logs</div>
<Row
  label="Data Folder"
  description="{dataDir ??
    "The server's default folder"} · accounts, prepared content, logs, sessions and update backups. Keep it outside the game folder."
  value="Change"
  chevron
  onclick={changeData}
/>
<Row label="Open Data Folder" chevron onclick={openData} />

<div class="ps-section">Servers</div>
<Row
  label="Your Servers"
  description="This PC's own server and the ones on your other PCs, picked on Server."
  chevron
  onclick={() => router.go("server")}
/>
<Select
  label="When I Close While My Shared Server Runs"
  description="Your other PCs may be on your shared server. Keep it running and the launcher closes without it. A server that is not shared stops when the launcher closes."
  options={closeOptions}
  value={closeAction}
  onchange={(value) => void servers.setCloseAction(value)}
/>

{#if note}<Notice kind={note.kind === "ready" ? "done" : "warn"}>{note.text}</Notice>{/if}
