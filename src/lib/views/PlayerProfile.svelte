<script lang="ts">
  import Avatar from "$lib/console/Avatar.svelte";
  import Button from "$lib/console/Button.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import SavedDataActions from "$lib/console/SavedDataActions.svelte";
  import Tabs from "$lib/console/Tabs.svelte";
  import { navScope } from "$lib/console/focus";
  import type { GameModule } from "$lib/games/module";
  import type { Person } from "$lib/state/profiles";
  import { router } from "$lib/state/router.svelte";

  let {
    person,
    games,
    onEdit,
    onSwitch,
  }: {
    person: Person;
    games: readonly GameModule[];
    onEdit: () => void;
    onSwitch: () => void;
  } = $props();
  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "games", label: "Games" },
  ];
  let tab = $derived(router.route.section === "games" ? "games" : "overview");
</script>

<main class="profile" use:navScope={{ onBack: () => router.go("home") }}>
  <header>
    <Avatar name={person.picture} color={person.picture} src={person.image} size={88} />
    <div>
      <p>Local profile</p>
      <h1>{person.name}</h1>
    </div>
  </header>
  <Tabs
    initialFocus
    label="Your profile"
    items={tabs}
    value={tab}
    onselect={(page) => router.go("player", page)}
  />
  {#key tab}
    <section
      class="pane ps-enter"
      aria-label={tab === "games" ? "Profile games" : "Profile overview"}
      data-nav-group
    >
      {#if tab === "overview"}
        <Row
          label="Games"
          value={String(games.length)}
          chevron
          onclick={() => router.go("player", "games")}
        />
        <Row
          label="Edit profile"
          description="Change your name or picture."
          chevron
          onclick={onEdit}
        />
        <Row label="Switch profile" chevron onclick={onSwitch} />
      {:else if !games.length}
        <Notice>No games added to this profile yet.</Notice>
        <Button label="Add a game" onclick={() => router.go("add")} />
      {:else}
        {#each games as game (game.id)}
          <article>
            <div class="game">
              {#if game.cover}<img src={game.cover} alt="" />{/if}
              <h2>{game.name}</h2>
            </div>
            {#each game.profileDetails ?? [] as detail (detail.label)}
              <InfoRow
                label={detail.label}
                value={detail.value}
                stack={detail.path}
                mono={detail.path}
              />
            {:else}
              <InfoRow label="Save location" value="Unavailable" />
            {/each}
            <SavedDataActions save={game.savedData} gameName={game.name} />
            {#each game.profileLinks ?? [] as link (link.label)}
              <Row
                label={link.label}
                chevron
                onclick={() => router.game(game.id, link.section, link.sub)}
              />
            {/each}
          </article>
        {/each}
      {/if}
    </section>
  {/key}
</main>

<style>
  .profile {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
    padding: 28px 8% 0;
    color: var(--ps-text);
  }
  header,
  .game {
    display: flex;
    align-items: center;
    gap: 22px;
  }
  header {
    margin-bottom: 20px;
  }
  h1,
  h2,
  p {
    margin: 0;
  }
  h1 {
    font-size: 38px;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  p {
    color: var(--ps-soft);
    font-size: 15px;
    margin-bottom: 4px;
  }
  .pane {
    overflow-y: auto;
    min-height: 0;
    padding: 14px 6px 24px;
  }
  article + article {
    margin-top: 24px;
  }
  .game {
    gap: 14px;
    padding: 4px 14px 12px;
  }
  .game img {
    width: 52px;
    height: 52px;
    object-fit: cover;
    border-radius: var(--ps-radius);
  }
  h2 {
    font-size: 22px;
    font-weight: 500;
  }
</style>
