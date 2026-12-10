<script lang="ts">
  import type { ServerCheck } from "../../api/types";
  import Button from "$lib/console/Button.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import TextField from "$lib/console/TextField.svelte";
  import { isLive } from "../../state/launchbar";
  import { checkWords, parsePairing } from "../../state/serverpicker";
  import { servers } from "../../state/servers.svelte";
  import { session } from "../../state/session.svelte";
  import CodeField from "./CodeField.svelte";

  // Add a server (I3): a name and the pairing code from the other PC's
  // Server screen. Check asks that server what it is before anything is
  // saved; the result says what works here and why a server cannot be
  // used. Save and Use picks it at once; Save for Later keeps it in the
  // list.
  let name = $state("");
  let pairing = $state("");
  let checking = $state(false);
  let saving = $state(false);
  let result = $state<ServerCheck | null>(null);
  let problem = $state<string | null>(null);

  let thisPcRuns = $derived(servers.inUse === null && isLive(session.status?.state));
  let words = $derived(result ? checkWords(result, name, thisPcRuns) : null);

  function valid(): boolean {
    const parsed = parsePairing(pairing);
    if (!parsed.ok) {
      problem = parsed.message;
      return false;
    }
    if (!parsed.value.token) {
      problem =
        "The pairing code has no token. Copy the whole code from that server's Server screen.";
      return false;
    }
    return true;
  }

  async function check() {
    problem = null;
    result = null;
    if (!valid()) return;
    checking = true;
    try {
      result = await servers.check(pairing);
    } catch (e) {
      problem = String(e instanceof Error ? e.message : e);
    } finally {
      checking = false;
    }
  }

  async function save(useNow: boolean) {
    problem = null;
    if (!valid()) return;
    saving = true;
    try {
      await servers.add(name, pairing, useNow);
    } catch (e) {
      problem = String(e instanceof Error ? e.message : e);
    } finally {
      saving = false;
    }
  }

  function cancel() {
    servers.adding = false;
  }
</script>

<div class="ps-section">Add a Server</div>
<Notice
  >On the other PC: Server › Let Your Other PCs Use This Server › Copy Pairing Code. Paste the whole
  code, or the address and then the token.</Notice
>
<TextField label="Name" placeholder="Garage PC" bind:value={name} maxLength={48} />
<CodeField label="Pairing Code" bind:value={pairing} />

{#if words}
  <div class="ps-section">What it answered</div>
  <Notice kind={words.ok ? "done" : "warn"}
    >{words.title}{#if result?.state === "online"}
      · {result.ping_ms} ms{/if}</Notice
  >
  {#if words.features.length > 0}
    <InfoRow label="Works Here" value={words.features.join(" · ")} />
  {/if}
  <p class="line" role="status">{words.line}</p>
{/if}
{#if problem}<Notice kind="warn">{problem}</Notice>{/if}

<div class="buttons">
  {#if words?.ok}
    <Button
      label={saving ? "Saving…" : "Save and Use"}
      disabled={saving}
      onclick={() => void save(true)}
    />
    <Button label="Save for Later" disabled={saving} onclick={() => void save(false)} />
    <Button
      label={checking ? "Checking…" : "Check Again"}
      disabled={checking || saving}
      onclick={() => void check()}
    />
  {:else}
    <Button
      label={checking ? "Checking…" : "Check"}
      disabled={checking || saving}
      onclick={() => void check()}
    />
  {/if}
  <Button label="Cancel" disabled={saving} onclick={cancel} />
</div>

<style>
  .line {
    margin: 8px 18px;
    padding: 14px 16px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.04);
    color: var(--ps-soft);
    font-size: 15px;
    line-height: 1.45;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    padding: 16px 18px 4px;
  }
</style>
