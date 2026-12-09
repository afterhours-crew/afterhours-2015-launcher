<script lang="ts">
  import CheckRow from "$lib/console/CheckRow.svelte";
  import Dialog from "$lib/console/Dialog.svelte";
  import { servers } from "$lib/state/servers.svelte";
  import { session } from "$lib/state/session.svelte";

  // Closing the launcher while its server is shared: keep the server
  // running for the other PCs, or stop it and close. Circle cancels.
  let remember = $state(false);
  let busy = $state(false);

  async function answer(keep: boolean) {
    if (busy) return;
    busy = true;
    try {
      await servers.closeDecision(keep, remember);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  title="Keep your server running?"
  buttons={[
    { label: "Keep Running", action: () => void answer(true) },
    { label: "Stop and Close", action: () => void answer(false) },
    { label: "Cancel", action: () => (session.closeAsk = false) },
  ]}
  onCancel={() => (session.closeAsk = false)}
>
  <p class="text">
    It is shared with your other PCs. If it keeps running, Server shows it next time and you can
    stop it there.
  </p>
  <CheckRow label="Always Do This When I Close the Launcher" bind:checked={remember} />
</Dialog>

<style>
  .text {
    margin: 0 0 10px;
  }
</style>
