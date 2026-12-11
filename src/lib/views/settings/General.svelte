<script lang="ts">
  import Notice from "$lib/console/Notice.svelte";
  import SwitchRow from "$lib/console/SwitchRow.svelte";
  import { session } from "$lib/state/session.svelte";

  // General: the launcher's own settings. A game's files and servers are on
  // the game's page.
  let saving = $state(false);
  let error = $state<string | null>(null);

  async function setDiscord(enabled: boolean) {
    saving = true;
    error = null;
    try {
      await session.save({ discord_presence: enabled });
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    } finally {
      saving = false;
    }
  }
</script>

<div class="ps-section">Discord</div>
<SwitchRow
  label="Show Activity on Discord"
  description="Shares whether you are in the launcher, starting the game, playing or hosting. Discord must be open with activity sharing on. Your driver name, save and server address are never shared."
  checked={session.settings.discord_presence}
  onchange={(on) => {
    if (!saving) void setDiscord(on);
  }}
/>
{#if error}<Notice kind="warn">{error}</Notice>{/if}
