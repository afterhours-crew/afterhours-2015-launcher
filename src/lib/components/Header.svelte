<script lang="ts">
  import type { Snippet } from "svelte";
  import IconArrowLeft from "@tabler/icons-svelte/icons/arrow-left";
  import { initials } from "$lib/state/launchbar";
  import { featureReady } from "$lib/state/capabilities";
  import { navItems, type NavItem, type View } from "$lib/state/routes";
  import { session } from "$lib/state/session.svelte";
  import Mark from "./Mark.svelte";
  import NavPills from "./NavPills.svelte";
  import WindowControls from "./WindowControls.svelte";

  let {
    view,
    onNavigate,
    driverName,
    subline = null,
    avatar = null,
    online = false,
    showNav = true,
    game = null,
    play,
  }: {
    view: View;
    onNavigate: (view: View) => void;
    driverName: string;
    /** "REP 18 · $250,000" from the save; nothing without the profile. */
    subline?: string | null;
    avatar?: string | null;
    online?: boolean;
    showNav?: boolean;
    /** Inside a game's hub: its name, after a way back to the games home. */
    game?: string | null;
    /** The compact Play, left of the profile pill, on views without the launch bar. */
    play?: Snippet;
  } = $props();
  const COLORS = ["style", "speed", "build", "crew", "outlaw", "peach"];
  let fill = $derived(COLORS.includes(avatar ?? "") ? `var(--${avatar})` : "var(--style)");

  let items: (NavItem & { dot?: string })[] = $derived(
    navItems((feature) => featureReady(session.info?.server, feature)),
  );
</script>

<header data-tauri-drag-region>
  {#if game}
    <div class="brand">
      <button
        type="button"
        class="back"
        aria-label="Back to games"
        title="Back to games"
        onclick={() => onNavigate("home")}
        ><IconArrowLeft size={18} stroke={1.8} aria-hidden="true" /></button
      >
      <span class="game">{game}</span>
    </div>
  {:else}
    <button type="button" class="brand" onclick={() => onNavigate("home")} aria-label="Games">
      <Mark />
      <span class="wordmark">Afterhours</span>
    </button>
  {/if}
  {#if showNav}
    <NavPills current={view} {items} {onNavigate} />
  {:else}
    <span></span>
  {/if}
  <div class="right">
    {#if play}{@render play()}{/if}
    {#if showNav}
      <div class="profile ah-glass flat">
        <span class="avatar" class:online style="background: {fill}" aria-hidden="true"
          >{initials(driverName)}</span
        >
        <span class="who">
          <span class="name">{driverName}</span>
          {#if subline}<span class="t-data-small sub">{subline}</span>{/if}
        </span>
      </div>
      <span class="divider" aria-hidden="true"></span>
    {/if}
    <WindowControls />
  </div>
</header>

<style>
  header {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 16px;
    padding: var(--header-top) var(--space-6) 0;
  }
  /* At the narrowest window the header wraps; Play and the window buttons
     stay on one row with the profile, centred on it. */
  .right {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .back {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ink);
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.06);
  }
  .back:hover {
    background: var(--hover);
  }
  .game {
    font-weight: 700;
    font-size: 18px;
  }
  .wordmark {
    font-weight: 700;
    font-size: 20px;
    letter-spacing: 0.02em;
  }
  .profile {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px var(--space-4) 4px 4px;
    border-radius: var(--radius-pill);
  }
  /* Sets the window buttons apart from the driver. */
  .divider {
    width: 1px;
    height: 24px;
    background: var(--graphite-outline);
  }
  .avatar {
    width: var(--avatar-md);
    height: var(--avatar-md);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--on-ink);
    font-weight: 700;
    font-size: 13px;
  }
  .avatar.online {
    box-shadow:
      0 0 0 2px rgba(18, 16, 21, 0.8),
      0 0 0 4px var(--crew);
  }
  .who {
    display: flex;
    flex-direction: column;
    line-height: 1.15;
  }
  .name {
    font-weight: 600;
    font-size: 14px;
  }
  .sub {
    color: var(--ink-soft);
  }
</style>
