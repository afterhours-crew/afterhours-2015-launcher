<script lang="ts">
  import Button from "$lib/console/Button.svelte";
  import Notification from "$lib/console/Notification.svelte";
  import { router } from "$lib/state/router.svelte";
  import { session } from "$lib/state/session.svelte";
  import { updater } from "$lib/state/updater.svelte";

  // A launcher update that is ready, as a console notification: what it
  // brings in a line or two, and Update (Download where this copy cannot
  // install itself), Later, Details and Skip.
  let candidate = $derived(updater.candidate);
  let serverLine = $derived.by(() => {
    const server = candidate?.server;
    const current = session.serverTag;
    if (!server || !current) return null;
    return server.tag === current
      ? `Same server, ${current}.`
      : `Server ${current} → ${server.tag}. Your saves are copied first.`;
  });
  let firstNotes = $derived(
    (candidate?.notes ?? "")
      .split(/\r?\n/)
      .map((l) => l.replace(/^[#*\-\s]+/, "").trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(" "),
  );
  let progress = $derived.by(() => {
    const p = updater.progress;
    if (!p) return null;
    const mb = (n: number) => (n / 1_048_576).toFixed(1);
    return p.total ? `${mb(p.downloaded)} of ${mb(p.total)} MB` : `${mb(p.downloaded)} MB`;
  });
  let busy = $derived(updater.phase === "downloading" || updater.phase === "installing");
</script>

{#if candidate}
  <Notification
    title="Launcher {candidate.version} is ready"
    kind={updater.phase === "error" ? "warn" : busy ? "busy" : "update"}
  >
    {#if updater.phase === "downloading"}
      Downloading{progress ? ` · ${progress}` : "…"}
    {:else if updater.phase === "installing"}
      Installing. The launcher closes and reopens by itself.
    {:else if updater.phase === "waiting" || updater.phase === "error"}
      {updater.message}
    {:else}
      {#if serverLine}<span class="line">{serverLine}</span>{/if}
      {#if firstNotes}<span class="line notes">{firstNotes}</span>{/if}
    {/if}
    {#snippet actions()}
      {#if !busy}
        {#if updater.canInstall}
          <Button
            label="Update"
            small
            disabled={updater.phase === "waiting"}
            onclick={() => void updater.install()}
          />
        {:else}
          <Button label="Download" small onclick={() => void updater.download()} />
        {/if}
        <Button label="Later" small onclick={() => updater.later()} />
        <Button label="Details" small onclick={() => router.go("settings", "updates")} />
        <Button label="Skip This Version" small onclick={() => void updater.skip()} />
      {/if}
    {/snippet}
  </Notification>
{/if}

<style>
  .line {
    display: block;
  }
  .notes {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>
