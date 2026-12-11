<script lang="ts">
  import { navScope } from "$lib/console/focus";
  import SideMenu from "$lib/console/SideMenu.svelte";
  import "$lib/console/console.css";
  import { router } from "$lib/state/router.svelte";
  import About from "./settings/About.svelte";
  import Components from "./settings/Components.svelte";
  import General from "./settings/General.svelte";
  import Support from "./settings/Support.svelte";
  import Updates from "./settings/Updates.svelte";

  // The launcher's Settings, as the console's settings screens: categories
  // on the left, the open category's rows on the right. Moving the
  // highlight onto a category opens it; Circle goes back to the games.
  // `#/settings/updates`, `#/settings/components` and `#/settings/about`
  // open those categories.
  type Page = "general" | "updates" | "components" | "about" | "support";
  const PAGES: { id: Page; label: string }[] = [
    { id: "general", label: "General" },
    { id: "updates", label: "Updates" },
    { id: "components", label: "Components" },
    { id: "about", label: "About This Build" },
    { id: "support", label: "Community & Support" },
  ];
  const routed = router.route.section;
  let page: Page = $state(
    routed === "updates" || routed === "about" || routed === "components" ? routed : "general",
  );
</script>

<div class="settings" use:navScope={{ onBack: () => router.go("home") }}>
  <SideMenu items={PAGES} bind:value={page} label="Settings" />
  <section
    class="page"
    data-nav-group
    data-nav-first
    aria-label={PAGES.find((p) => p.id === page)?.label}
  >
    {#key page}
      <div class="ps-enter">
        {#if page === "general"}
          <General />
        {:else if page === "updates"}
          <Updates />
        {:else if page === "components"}
          <Components />
        {:else if page === "about"}
          <About />
        {:else}
          <Support />
        {/if}
      </div>
    {/key}
    <p class="legal">
      Community preservation project. Not affiliated with Electronic Arts or Ghost Games. The
      launcher is MPL-2.0; a server's license and notices are kept beside it, in the launcher's
      folder.
    </p>
  </section>
</div>

<style>
  .settings {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 40px;
    padding: 34px 68px 0 84px;
    color: var(--ps-text);
  }
  .page {
    min-height: 0;
    overflow: auto;
    max-width: 760px;
    padding: 0 8px 32px 2px;
  }
  .legal {
    margin: 28px 18px 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--ps-dim);
  }
</style>
