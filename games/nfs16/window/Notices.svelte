<script lang="ts">
  import Button from "$lib/console/Button.svelte";
  import Notification from "$lib/console/Notification.svelte";
  import { router } from "$lib/state/router.svelte";
  import { go, ID } from "./nav";
  import { launch } from "./state/launch.svelte";
  import { serverChangeNotice } from "./state/serverchange";
  import { session } from "./state/session.svelte";

  // What this game has to say, in the window's notifications column: why a
  // session did not start, that a session keeps the window open, that the
  // server is stopping or being switched, and that an update changed it.
  let noticeDismissed = $state(false);
  let notice = $derived(
    session.serverTag && !noticeDismissed
      ? serverChangeNotice(session.settings.last_server_tag, session.serverTag)
      : null,
  );
  let route = $derived(router.route);
  let onServer = $derived(route.view === "game" && route.game === ID && route.section === "server");
  let model = $derived(launch.model);
</script>

{#if session.closeBlocked}
  <Notification title="A session is running" kind="warn">
    Stop it before closing the launcher: closing now would end your game.
    {#snippet actions()}
      <Button label="OK" small onclick={() => (session.closeBlocked = false)} />
    {/snippet}
  </Notification>
{/if}
{#if session.refusal}
  {@const refusal = session.refusal}
  <!-- Why the session or Play did not start, in plain words, with what
       to do; the program's own line stays in the log (refusals.ts). -->
  <Notification title={refusal.title} kind="warn">
    {refusal.text}
    {#snippet actions()}
      {#if refusal.retry && model.play.action && !model.play.disabled}
        <Button
          label="Try Again"
          small
          onclick={() => {
            session.refusal = null;
            launch.play();
          }}
        />
      {/if}
      <Button
        label="Show Log"
        small
        onclick={() => {
          session.refusal = null;
          go("logs", "sessions");
        }}
      />
      <Button label="OK" small onclick={() => (session.refusal = null)} />
    {/snippet}
  </Notification>
{/if}
{#if session.error}
  <Notification title="Something went wrong" kind="warn">{session.error}</Notification>
{/if}
{#if session.closing}
  <Notification title="Closing" kind="busy">
    Stopping your server before the launcher closes. This takes a few seconds.
  </Notification>
{/if}
{#if session.switching && !onServer}
  <Notification title="Switching servers" kind="busy">{session.switching}</Notification>
{/if}
{#if route.view !== "setup" && notice}
  <Notification title="Server updated">
    {notice}
    {#snippet actions()}
      <Button label="OK" small onclick={() => (noticeDismissed = true)} />
    {/snippet}
  </Notification>
{/if}
