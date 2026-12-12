<script lang="ts">
  import { untrack } from "svelte";
  import IconPlus from "@tabler/icons-svelte/icons/plus";
  import AvatarPicker from "$lib/console/AvatarPicker.svelte";
  import Avatar from "$lib/console/Avatar.svelte";
  import Button from "$lib/console/Button.svelte";
  import Dialog from "$lib/console/Dialog.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import PortraitRail from "$lib/console/PortraitRail.svelte";
  import TextField from "$lib/console/TextField.svelte";
  import { navScope } from "$lib/console/focus";
  import Mark from "$lib/components/Mark.svelte";
  import WindowControls from "$lib/components/WindowControls.svelte";
  import { profiles } from "$lib/state/profiles.svelte";
  import {
    pictures,
    putProfile,
    removeProfile,
    type Person,
    type Picture,
    type Profiles,
  } from "$lib/state/profiles";

  let {
    onDone,
    onSave,
    editActive = false,
  }: {
    editActive?: boolean;
    onDone: () => void;
    onSave: (next: Profiles) => Promise<void>;
  } = $props();
  let step = $state<"choose" | "picture" | "name">("choose");
  let highlighted = $state(untrack(() => profiles.active?.id ?? profiles.data.people[0]?.id ?? 0));
  let editing = $state<number | null>(null);
  let name = $state("");
  let picture = $state<Picture>("peach");
  let image = $state<string>();
  let highlightedPicture = $state<Picture>("peach");
  let deleting = $state(false);
  let busy = $state(false);
  let problem = $state("");
  let people = $derived(profiles.data.people);
  let options = $derived([
    { id: 0, label: "Create profile" },
    ...people.map((p) => ({ id: p.id, label: p.name })),
  ]);
  let target = $derived(people.find((p) => p.id === highlighted));
  $effect(() => {
    if (profiles.loaded && !profiles.active && people.length)
      untrack(() => (highlighted = people[0]!.id));
  });
  untrack(() => {
    if (editActive && profiles.active) edit(profiles.active);
  });
  function edit(person?: Person) {
    problem = "";
    editing = person?.id ?? null;
    picture = person?.picture ?? "peach";
    image = person?.image;
    highlightedPicture = picture;
    name = person?.name ?? "";
    step = person ? "name" : "picture";
  }
  function back() {
    if (busy || profiles.needsRestart) return;
    problem = "";
    if (step === "picture") step = editing ? "name" : "choose";
    else if (step === "name" && editActive) onDone();
    else if (step === "name") step = editing ? "choose" : "picture";
    else if (profiles.active) onDone();
  }
  async function save(next: Profiles) {
    if (busy) return;
    busy = true;
    problem = "";
    try {
      await onSave(next);
      if (!profiles.needsRestart) onDone();
    } catch (e) {
      problem = String(e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  }
  function choose(id: number) {
    if (id === 0) edit();
    else if (id === profiles.data.active) onDone();
    else void save({ ...profiles.data, active: id, revision: profiles.data.revision + 1 });
  }
</script>

<header data-tauri-drag-region>
  <span class="brand"><Mark height={15} /> Afterhours</span><WindowControls />
</header>
<main class="profiles">
  {#key profiles.loaded && step}
    <section class="content" class:advance={step !== "choose"} use:navScope={{ onBack: back }}>
      {#if profiles.needsRestart}
        <h1>Opening your profile</h1>
        {#if problem}<Button
            label="Restart launcher"
            onclick={() => profiles.restart().catch((e) => (problem = String(e)))}
          />{/if}
      {:else if !profiles.loaded}
        {#if profiles.error}<Notice kind="warn">{profiles.error}</Notice><Button
            label="Try again"
            onclick={() => profiles.load()}
          />{/if}
      {:else if step === "choose"}
        <h1>{people.length ? "Choose a profile" : "Welcome to Afterhours"}</h1>
        <PortraitRail
          label="Profiles"
          items={options}
          bind:highlighted
          onchoose={choose}
          disabled={busy}
        >
          {#snippet portrait(id)}
            {@const person = people.find((p) => p.id === id)}
            {#if person}<Avatar
                src={person.image}
                name={person.picture}
                color={person.picture}
                size={132}
              />{:else}<IconPlus size={52} stroke={1.4} />{/if}
          {/snippet}
        </PortraitRail>
        <div class="actions">
          {#if target}<Button
              label="Edit profile"
              disabled={busy}
              onclick={() => edit(target)}
            />{/if}
          {#if profiles.active}<Button label="Back" disabled={busy} onclick={onDone} />{/if}
        </div>
      {:else if step === "picture"}
        <h1>Choose your picture</h1>
        <PortraitRail
          label="Profile pictures"
          items={[...pictures]}
          bind:highlighted={highlightedPicture}
          onchoose={(id) => {
            picture = id;
            image = undefined;
            step = "name";
          }}
        >
          {#snippet portrait(id)}<Avatar name={id} color={id} size={132} />{/snippet}
        </PortraitRail>
        <div class="actions">
          <AvatarPicker
            onpick={(src) => {
              image = src;
              step = "name";
            }}
          />
          <Button label="Back" onclick={back} />
        </div>
      {:else}
        <h1>{editing ? "Edit profile" : "Create your profile"}</h1>
        <button
          type="button"
          class="change-picture ps-hl"
          aria-label="Change profile picture"
          data-nav
          disabled={busy}
          onclick={() => {
            highlightedPicture = picture;
            step = "picture";
          }}
        >
          <Avatar src={image} name={picture} color={picture} size={112} />
        </button>
        <div class="field">
          <TextField
            primary
            label="Name"
            placeholder="Enter your name"
            bind:value={name}
            maxLength={32}
          />
        </div>
        <div class="actions">
          <Button label="Back" disabled={busy} onclick={back} />
          <Button
            label={editing ? "Save changes" : "Create profile"}
            disabled={!name.trim() || busy}
            onclick={() => save(putProfile(profiles.data, editing, name, picture, image))}
          />
          {#if editing}<Button
              label="Remove profile"
              disabled={busy}
              onclick={() => (deleting = true)}
            />{/if}
        </div>
      {/if}
      {#if problem}<Notice kind="warn">{problem}</Notice>{/if}
    </section>
  {/key}
</main>
{#if deleting}
  <Dialog
    title="Remove {people.find((p) => p.id === editing)?.name}?"
    onCancel={() => (deleting = false)}
    buttons={[
      { label: "Cancel", action: () => (deleting = false) },
      {
        label: "Remove profile",
        action: () => {
          deleting = false;
          if (editing) void save(removeProfile(profiles.data, editing));
        },
      },
    ]}>This removes the profile from the chooser. Its saved game files stay on this PC.</Dialog
  >
{/if}

<style>
  header {
    display: flex;
    justify-content: space-between;
    align-items: start;
    padding: 8px 8px 0 56px;
    z-index: 1;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 24px;
    font-size: 15px;
    color: var(--ps-text);
  }
  .profiles {
    position: relative;
    flex: 1;
    min-height: 0;
    display: grid;
    align-items: center;
    text-align: center;
    color: var(--ps-text);
  }
  .content {
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 22px;
    padding-bottom: 64px;
  }
  h1 {
    font-weight: 400;
    font-size: 36px;
    margin: 0 0 14px;
  }
  .advance {
    animation: enter-step var(--motion-base) var(--ease-out) both;
  }
  @keyframes enter-step {
    from {
      opacity: 0;
      transform: translateX(20px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  .field {
    width: 460px;
    text-align: left;
  }
  .actions {
    display: flex;
    justify-content: center;
    gap: 16px;
    min-height: 48px;
  }
  .change-picture {
    padding: 8px;
    border-radius: 50%;
    display: grid;
    place-items: center;
  }
</style>
