<script lang="ts">
  import Notice from "$lib/console/Notice.svelte";
  import SwitchRow from "$lib/console/SwitchRow.svelte";
  import { PRESENCE } from "$lib/games/registry";
  import { launcher } from "$lib/state/launcher.svelte";

  // A game's own switch for its Discord presence, for its settings: whether
  // the player lets this game show what they are doing (src-tauri/src/presence).
  // The launcher keeps every game's choice; a game says only what it shares.
  // Nothing shows for a game without a Discord application in the list.
  let { game, description }: { game: string; description: string } = $props();

  let saving = $state(false);
  let error = $state<string | null>(null);

  async function set(shared: boolean) {
    saving = true;
    error = null;
    try {
      await launcher.save({ discord: { ...launcher.settings.discord, [game]: shared } });
    } catch (e) {
      error = String(e instanceof Error ? e.message : e);
    } finally {
      saving = false;
    }
  }
</script>

{#if PRESENCE.has(game)}
  <SwitchRow
    label="Show Activity on Discord"
    {description}
    checked={launcher.settings.discord?.[game] ?? false}
    onchange={(on) => {
      if (!saving) void set(on);
    }}
  />
  {#if error}<Notice kind="warn">{error}</Notice>{/if}
{/if}
