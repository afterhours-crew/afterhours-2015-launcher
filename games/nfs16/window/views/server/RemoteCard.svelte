<script lang="ts">
  import IconKey from "@tabler/icons-svelte/icons/key";
  import IconPencil from "@tabler/icons-svelte/icons/pencil";
  import IconPlayerPlay from "@tabler/icons-svelte/icons/player-play";
  import IconPlayerStop from "@tabler/icons-svelte/icons/player-stop";
  import IconTrash from "@tabler/icons-svelte/icons/trash";
  import type { ServerEntry } from "../../api/types";
  import Dialog from "$lib/console/Dialog.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import TextField from "$lib/console/TextField.svelte";
  import { formatDuration } from "$lib/state/format";
  import { isLive } from "../../state/launchbar";
  import { featureWords, remoteChip, remoteFacts } from "../../state/serverpicker";
  import { servers } from "../../state/servers.svelte";
  import { session } from "../../state/session.svelte";
  import CodeField from "./CodeField.svelte";
  import StatusDot from "./StatusDot.svelte";

  // A server on another PC (I2): what the last check found, Use or Stop,
  // Rename, a new pairing code (needed when the token was refused) and
  // Forget, then its details and what works here. In use it has Stop
  // Server (asked in a dialog); looked at from another server it has Use
  // This Server, which switches.
  let { entry, now, inUse }: { entry: ServerEntry; now: number; inUse: boolean } = $props();

  let health = $derived(servers.healthOf(entry.id));
  let chip = $derived(remoteChip(health));
  let online = $derived(health?.state === "online");
  let refused = $derived(health?.state === "refused");
  let connectedFor = $derived(
    inUse && servers.connectedAt && (session.adopted || session.running)
      ? formatDuration(now - servers.connectedAt.getTime())
      : null,
  );
  let thisPcRuns = $derived(servers.inUse === null && isLive(session.status?.state));
  let shared = $derived(session.settings.share_address !== null);
  let facts = $derived(remoteFacts(entry, health, connectedFor, new Date(now)));
  let features = $derived(
    featureWords(health?.state === "online" ? health.capabilities : entry.last_capabilities),
  );
  let using = $derived(
    online
      ? thisPcRuns && !shared
        ? `Use This Server stops this PC's server; Play, World, Profile and Map then follow ${entry.name}.`
        : `Play, World, Profile and Map follow ${entry.name} once you use it.`
      : `${entry.name} has to answer before it can be used.`,
  );

  let renaming = $state(false);
  let name = $state("");
  let forgetting = $state(false);
  let stopping = $state(false);
  let newCode = $state(false);
  let pairing = $state("");
  let note = $state<{ kind: "ready" | "warn"; text: string } | null>(null);

  function startRename() {
    name = entry.name;
    renaming = true;
    note = null;
  }

  async function rename() {
    await servers.rename(entry.id, name);
    renaming = false;
  }

  async function forget() {
    // The server in use cannot be forgotten: switch to this PC first.
    if (inUse) {
      await servers.use(null);
      if (servers.error) {
        forgetting = false;
        return;
      }
    }
    await servers.forget(entry.id);
    forgetting = false;
  }

  async function stop() {
    stopping = false;
    note = null;
    await session.stop();
    note = session.error
      ? { kind: "warn", text: session.error }
      : { kind: "ready", text: `Stop sent to ${entry.name}.` };
  }

  function startCode() {
    pairing = "";
    newCode = true;
    note = null;
  }

  async function saveCode() {
    note = null;
    if (await servers.setToken(entry.id, pairing)) {
      newCode = false;
      pairing = "";
      note = { kind: "ready", text: "New pairing code saved." };
    }
  }
</script>

<div class="ps-section head">
  <StatusDot dot={chip.dot} />{entry.name} · {inUse ? "In use" : chip.word}
</div>
{#if !inUse}
  <Row
    label="Use This Server"
    description={using}
    value={chip.word}
    disabled={servers.busy !== null || !online}
    onclick={() => void servers.use(entry.id)}
  >
    {#snippet icon()}<IconPlayerPlay size={20} stroke={1.7} />{/snippet}
  </Row>
  {#if !online}<Notice>{using}</Notice>{/if}
{:else}
  <Row
    label="Stop Server"
    description="Stops {entry.name} for everyone on it."
    value={chip.word}
    disabled={!online && !session.adopted}
    onclick={() => (stopping = true)}
  >
    {#snippet icon()}<IconPlayerStop size={20} stroke={1.7} />{/snippet}
  </Row>
{/if}
{#if refused}
  <Notice kind="warn"
    >{entry.name} refused the saved token. Copy its pairing code again on that PC and enter it under New
    Pairing Code.</Notice
  >
{/if}
<Row
  label="New Pairing Code"
  description="When {entry.name}'s token changed: the code from its Server screen."
  value={refused ? "Needed" : null}
  chevron
  onclick={startCode}
>
  {#snippet icon()}<IconKey size={20} stroke={1.7} />{/snippet}
</Row>
<Row label="Rename" value={entry.name} chevron onclick={startRename}>
  {#snippet icon()}<IconPencil size={20} stroke={1.7} />{/snippet}
</Row>
<Row
  label="Forget This Server"
  description={inUse
    ? `Switches back to this PC first, then removes ${entry.name} from the list.`
    : `Removes ${entry.name} from the list.`}
  onclick={() => (forgetting = true)}
>
  {#snippet icon()}<IconTrash size={20} stroke={1.7} />{/snippet}
</Row>
{#if servers.error}<Notice kind="warn">{servers.error}</Notice>{/if}
{#if note}<Notice kind={note.kind === "ready" ? "done" : "warn"}>{note.text}</Notice>{/if}

<div class="ps-section">Details</div>
{#each facts as fact (fact.label)}
  <InfoRow label={fact.label} value={fact.value} mono={fact.label === "Address"} />
{/each}
{#if features.length > 0}
  <InfoRow label="Works Here" value={features.join(" · ")} />
{/if}

{#if renaming}
  <Dialog
    title="Rename {entry.name}"
    buttons={[
      { label: "Save", action: () => void rename() },
      { label: "Cancel", action: () => (renaming = false) },
    ]}
    onCancel={() => (renaming = false)}
  >
    <TextField label="Name" bind:value={name} maxLength={48} />
  </Dialog>
{/if}

{#if newCode}
  <Dialog
    title="New Pairing Code"
    buttons={[
      { label: "Save", action: () => void saveCode() },
      { label: "Cancel", action: () => (newCode = false) },
    ]}
    onCancel={() => (newCode = false)}
  >
    <p class="text">
      On {entry.name}: Server › Let Your Other PCs Use This Server › Copy Pairing Code.
    </p>
    <CodeField label="New Pairing Code" bind:value={pairing} />
    {#if servers.error}<Notice kind="warn">{servers.error}</Notice>{/if}
  </Dialog>
{/if}

{#if forgetting}
  <Dialog
    title="Forget {entry.name}?"
    buttons={[
      { label: "Forget", action: () => void forget() },
      { label: "Keep", action: () => (forgetting = false) },
    ]}
    onCancel={() => (forgetting = false)}
  >
    {inUse
      ? `${entry.name} is in use: Forget switches back to this PC first.`
      : `${entry.name} leaves the list. Add it again with its pairing code.`}
  </Dialog>
{/if}

{#if stopping}
  <Dialog
    title="Stop {entry.name} for everyone on it?"
    buttons={[
      { label: "Stop", action: () => void stop() },
      { label: "Cancel", action: () => (stopping = false) },
    ]}
    onCancel={() => (stopping = false)}
  />
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .text {
    margin: 0 0 8px;
  }
</style>
