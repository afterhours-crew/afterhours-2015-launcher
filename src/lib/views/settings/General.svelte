<script lang="ts">
  import Glass from "$lib/components/Glass.svelte";
  import InfoButton from "$lib/components/InfoButton.svelte";
  import Note from "$lib/components/Note.svelte";
  import Toggle from "$lib/components/Toggle.svelte";
  import { session } from "$lib/state/session.svelte";

  // The launcher's own settings; a game's files and servers are on its page.
  let savingDiscord = $state(false);
  let discordError = $state<string | null>(null);

  async function setDiscord(enabled: boolean) {
    savingDiscord = true;
    discordError = null;
    try {
      await session.save({ discord_presence: enabled });
    } catch (e) {
      discordError = failure(e);
    } finally {
      savingDiscord = false;
    }
  }

  function failure(e: unknown): string {
    return String(e instanceof Error ? e.message : e);
  }
</script>

<div class="panels">
  <Glass radius="panel" label="Discord" class="panel rows-panel">
    <div class="list-row tall">
      <span class="grow text">
        <span class="name" id="discord-presence-label">
          Show activity on Discord
          <InfoButton
            label="About Discord activity"
            text="Shares whether you are in the launcher, starting the game, playing or hosting on this PC. Discord must be open and activity sharing enabled there. Your driver name, save and server address are never shared. Turning this off or closing the launcher clears its activity."
          />
        </span>
      </span>
      <Toggle
        checked={session.settings.discord_presence}
        labelledby="discord-presence-label"
        disabled={savingDiscord}
        onchange={(value) => void setDiscord(value)}
      />
    </div>
    {#if discordError}<div class="note"><Note kind="warn">{discordError}</Note></div>{/if}
  </Glass>
</div>

<style>
  .panels {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }
  .tall {
    min-height: 72px;
  }
  .text {
    display: flex;
    flex-direction: column;
  }
  .name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
  }
  .note {
    padding: 4px 0 16px;
  }
</style>
