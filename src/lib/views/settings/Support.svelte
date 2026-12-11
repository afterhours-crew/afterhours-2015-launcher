<script lang="ts">
  import DiagnosticReports from "$lib/views/DiagnosticReports.svelte";
  import IconBrandDiscord from "@tabler/icons-svelte/icons/brand-discord";
  import IconBrandPatreon from "@tabler/icons-svelte/icons/brand-patreon";
  import { openUrl } from "$lib/api/tauri";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import { DISCORD, supportHost, supportLinks } from "$lib/state/support";

  // Community & Support: the Discord, where players and the people behind
  // the games talk, then the permanent home of the Patreon link. Each row
  // opens in the system browser.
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

<div class="ps-section">Community</div>
<Row
  label={DISCORD.label}
  description="{DISCORD.about} · {supportHost(DISCORD.url)}"
  chevron
  onclick={() => open(DISCORD.url)}
>
  {#snippet icon()}<IconBrandDiscord size={22} stroke={1.6} />{/snippet}
</Row>

<div class="ps-section">Support</div>
<Notice>Afterhours is free and stays free. If it keeps your games running, you can chip in.</Notice>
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

<DiagnosticReports />
