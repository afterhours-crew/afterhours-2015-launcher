<script lang="ts">
  import type { UpdateMode } from "$lib/api/types";
  import Button from "$lib/console/Button.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import Select from "$lib/console/Select.svelte";
  import { session } from "$lib/state/session.svelte";
  import { updater } from "$lib/state/updater.svelte";
  import { effectiveMode, offeredModes } from "$lib/state/updates";

  // Updates: when the launcher installs updates, which version this is and
  // Check Now; an available version with its notes and Update or Download.
  const LABELS: Record<UpdateMode, string> = { ask: "Ask Me", auto: "Automatic", off: "Off" };

  // A copy from the no-install ZIP cannot install, so it has no Automatic.
  let modes = $derived(
    offeredModes(updater.canInstall).map((value) => ({ value, label: LABELS[value] })),
  );
  let mode = $derived(effectiveMode(session.settings.updates.mode, updater.canInstall));
  let candidate = $derived(updater.candidate);

  let statusLine = $derived.by(() => {
    const at = updater.checkedAt?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const server = session.serverTag ? ` · server ${session.serverTag}` : "";
    switch (updater.phase) {
      case "checking":
        return "Checking…";
      case "current":
        return `Up to date${at ? ` · checked ${at}` : ""}${server}`;
      case "available":
      case "waiting":
      case "downloading":
      case "installing":
        return candidate ? `Version ${candidate.version} is available` : server.slice(3);
      case "refused":
        return "An update was found but is not offered";
      case "error":
        return "The last check failed";
      default:
        return (
          (mode === "off" ? "Automatic checks are off" : "Checks run in the background") + server
        );
    }
  });

  let serverLine = $derived.by(() => {
    const server = candidate?.server;
    if (!server) return null;
    return server.tag === session.serverTag
      ? `Bundles the same server, ${server.tag}.`
      : `Bundles server ${server.tag} (you have ${session.serverTag}). Your saves are copied to the data folder's backups first; the first start after it may rebuild the content cache.`;
  });

  let modeHelp = $derived(
    updater.canInstall
      ? "Ask Me checks in the background and asks before installing. Automatic installs when no session runs. Off checks only when you press Check Now. Updates never install during a session and copy your saves first when the bundled server changes."
      : "Ask Me tells you when a new version is out. Off checks only when you press Check Now.",
  );
</script>

<div class="ps-section">Launcher</div>
<Select
  label="Install Updates"
  description={modeHelp}
  options={modes}
  value={mode}
  onchange={(next) => void updater.setMode(next)}
/>
<Row
  label="Check Now"
  description={statusLine}
  value="Afterhours {session.info?.launcher_version ?? ''}"
  disabled={updater.busy}
  onclick={() => void updater.check(true)}
/>

{#if candidate && updater.offer?.kind === "offer"}
  <div class="ps-section">
    Available · Afterhours {candidate.version}{#if candidate.date}
      · {candidate.date.slice(0, 10)}{/if}{#if updater.offer.skipped}
      · skipped{/if}
  </div>
  {#if serverLine}<Notice>{serverLine}</Notice>{/if}
  {#if candidate.notes}<pre class="notes">{candidate.notes}</pre>{/if}
  <div class="buttons">
    {#if updater.canInstall}
      <Button
        label="Update"
        disabled={updater.busy || updater.phase === "waiting"}
        onclick={() => void updater.install()}
      />
    {:else}
      <Button label="Download" disabled={updater.busy} onclick={() => void updater.download()} />
    {/if}
    <Button label="Skip This Version" onclick={() => void updater.skip()} />
  </div>
{/if}

{#if updater.message && ["refused", "waiting", "error"].includes(updater.phase)}
  <Notice kind="warn">{updater.message}</Notice>
{/if}
{#if updater.opened}
  <Notice kind="done"
    >Download the ZIP, close the launcher, then replace the files in its folder with the new ones.
    Your saves are not in that folder.</Notice
  >
{/if}
{#if !updater.canInstall}
  <Notice
    >This copy runs without installing, so it cannot update itself. When a new version is out, it
    opens the download page; the installer from that page updates by itself.</Notice
  >
{/if}
{#if updater.backup?.folder}
  <Notice kind="done">Saves copied to {updater.backup.folder}.</Notice>
{/if}
{#if session.info && !session.info.updater.configured && updater.canInstall}
  <Notice
    >This build has no update signing key, so it can look for updates but not install them. Released
    builds always have one.</Notice
  >
{/if}

<style>
  .notes {
    margin: 8px 18px 0;
    padding: 14px 16px;
    max-height: 220px;
    overflow: auto;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    color: var(--ps-soft);
    font-family: var(--font-ui);
    font-size: 14px;
    line-height: 1.5;
    white-space: pre-wrap;
  }
  .buttons {
    display: flex;
    gap: 14px;
    padding: 16px 18px 4px;
  }
</style>
