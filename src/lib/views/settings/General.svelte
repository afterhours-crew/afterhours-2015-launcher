<script lang="ts">
  import Notice from "$lib/console/Notice.svelte";
  import { GAMES } from "$lib/games/registry";

  // General: the launcher's own settings, then the rows each game brings
  // here. A game's files and servers are on the game's page.
  let rows = GAMES.filter((game) => game.Settings);
</script>

{#each rows as game (game.id)}
  {@const Rows = game.Settings!}
  <Rows />
{:else}
  <Notice>Nothing to set here yet. A game's settings are on the game's page.</Notice>
{/each}
