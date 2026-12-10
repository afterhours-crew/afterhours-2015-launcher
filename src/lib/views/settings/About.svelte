<script lang="ts">
  import { openUrl } from "$lib/api/tauri";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { GAMES } from "$lib/games/registry";
  import { launcher } from "$lib/state/launcher.svelte";
  import { RELEASES_URL } from "$lib/state/updates";

  // About this build: the launcher, then what each game says about the
  // server this build bundles for it, for troubleshooting.
  let info = $derived(launcher.info);
  let rows = GAMES.filter((game) => game.About);
</script>

{#if !info}
  <Notice>Versions show in the desktop window. This is the browser preview.</Notice>
{:else}
  <div class="ps-section">This build</div>
  <InfoRow
    label="Launcher"
    value="{info.launcher_version}{info.debug_build ? ' · development build' : ''}"
  />
{/if}
<Row label="Launcher Releases" value="GitHub" chevron onclick={() => void openUrl(RELEASES_URL)} />

{#each rows as game (game.id)}
  {@const Rows = game.About!}
  <div class="ps-section">{game.name}</div>
  <Rows />
{/each}
