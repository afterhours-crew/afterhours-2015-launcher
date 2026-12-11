<script lang="ts">
  import Notice from "$lib/console/Notice.svelte";
  import SwitchRow from "$lib/console/SwitchRow.svelte";
  import { GAMES, PRESENCE } from "$lib/games/registry";
  import { launcher } from "$lib/state/launcher.svelte";

  // General: the launcher's own settings, then the rows each game brings
  // here. A game's files and servers are on the game's page.
  let rows = GAMES.filter((game) => game.Settings);

  // One switch for every game's Discord presence (src-tauri/src/presence);
  // shown while some game has one.
  let saving = $state(false);
  let error = $state<string | null>(null);

  async function setDiscord(shared: boolean) {
    saving = true;
    error = null;
    try {
      await launcher.save({ discord: shared });
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    } finally {
      saving = false;
    }
  }
</script>

{#if PRESENCE.size > 0}
  <div class="ps-section">Discord</div>
  <SwitchRow
    label="Show Activity on Discord"
    description="Shows which game you are playing and what you are doing in it, such as driving or hosting, and for how long. Discord must be open with activity sharing on. Driver names, saves, mods and server addresses are never shared."
    checked={launcher.settings.discord}
    onchange={(on) => {
      if (!saving) void setDiscord(on);
    }}
  />
  {#if error}<Notice kind="warn">{error}</Notice>{/if}
{/if}
{#each rows as game (game.id)}
  {@const Rows = game.Settings!}
  <Rows />
{:else}
  {#if PRESENCE.size === 0}
    <Notice>Nothing to set here yet. A game's settings are on the game's page.</Notice>
  {/if}
{/each}
