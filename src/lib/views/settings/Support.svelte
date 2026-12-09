<script lang="ts">
  import IconBrandPatreon from "@tabler/icons-svelte/icons/brand-patreon";
  import { openUrl } from "$lib/api/tauri";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { supportHost, supportLinks } from "$lib/state/support";

  // Support the project: the permanent home of the Patreon link. One line of
  // context, then a row per link, which opens in the system browser.
  let links = $derived(supportLinks());
  let note = $state<string | null>(null);

  async function open(url: string) {
    note = null;
    try {
      await openUrl(url);
    } catch (e) {
      note = String(e instanceof Error ? e.message : e);
    }
  }
</script>

<Notice>Afterhours is free and stays free. If it keeps your garage open, you can chip in.</Notice>
{#each links as link (link.key)}
  <Row
    label={link.label}
    description="{link.about} · {supportHost(link.url)}"
    chevron
    onclick={() => open(link.url)}
  >
    {#snippet icon()}<IconBrandPatreon size={22} stroke={1.6} />{/snippet}
  </Row>
{:else}
  <Notice>No support links in this build.</Notice>
{/each}
{#if note}<Notice kind="warn">{note}</Notice>{/if}
