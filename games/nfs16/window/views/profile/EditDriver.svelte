<script lang="ts">
  import { passive } from "$lib/console/passive";
  import type { Profile } from "../../api/types";
  import { driverPicture } from "../../state/driver-picture";
  import SwitchRow from "$lib/console/SwitchRow.svelte";
  import Avatar from "$lib/console/Avatar.svelte";
  import Button from "$lib/console/Button.svelte";
  import InfoRow from "$lib/console/InfoRow.svelte";
  import Notice from "$lib/console/Notice.svelte";
  import ColorPicker from "$lib/console/ColorPicker.svelte";
  import { driverName } from "../../state/profile";
  import { session } from "../../state/session.svelte";

  // Driver › Edit driver (H4). Preview the profile picture or a driver colour
  // before saving the choice for this game. Name, bank and REP live
  // in the save; changing them needs the server's account edit command
  // (track 4, the `account-edits` feature), so they show read-only and are
  // marked as coming.
  let { profile }: { profile: Profile | null; ready: boolean } = $props();

  type Colour = "style" | "speed" | "build" | "crew" | "outlaw" | "peach";
  const COLOURS: { value: Colour; label: string }[] = [
    { value: "style", label: "Pink" },
    { value: "speed", label: "Blue" },
    { value: "build", label: "Yellow" },
    { value: "crew", label: "Green" },
    { value: "outlaw", label: "Purple" },
    { value: "peach", label: "Peach" },
  ];

  let name = $derived(driverName(profile) ?? session.settings.player_name ?? "Driver");
  let saved = $derived((session.settings.avatar ?? "style") as Colour);
  // The colour being tried; it follows the saved one until another is picked.
  let picked = $state<Colour | null>(null);
  let draft = $derived(picked ?? saved);
  let useColor = $derived(session.settings.use_driver_color);
  let custom = $derived(driverPicture(false));
  let changed = $derived(draft !== saved || useColor !== session.settings.use_driver_color);
  let saving = $state(false);
  let saveError = $state<string | null>(null);
  let done = $state(false);

  async function save() {
    saving = true;
    saveError = null;
    done = false;
    try {
      await session.save({ avatar: draft, use_driver_color: useColor });
      picked = null;
      done = true;
    } catch (e) {
      saveError = String(e instanceof Error ? e.message : e);
    } finally {
      saving = false;
    }
  }
</script>

<div class="ps-section">Picture</div>
<div class="preview" use:passive>
  <Avatar src={useColor ? undefined : custom} {name} color={draft} size={72} />
  <span class="caption">
    <span class="who">{name}</span>
    <span
      >{custom && !useColor
        ? "Launcher profile picture"
        : (COLOURS.find((c) => c.value === draft)?.label ?? "")}{changed
        ? " · not saved yet"
        : ""}</span
    >
  </span>
</div>
{#if custom}
  <SwitchRow
    label="Use launcher profile picture"
    bind:checked={
      () => !useColor,
      (value) => {
        useColor = !value;
        done = false;
      }
    }
  />
{/if}
{#if !custom || useColor}
  <ColorPicker
    options={COLOURS.map((c) => ({ ...c, color: `var(--${c.value})` }))}
    bind:value={() => draft, (next) => ((picked = next), (done = false))}
    label="Picture colour"
  />
{/if}
<div class="buttons">
  <Button label="Save" disabled={saving || !changed} onclick={save} />
</div>
{#if saveError}<Notice kind="warn">{saveError}</Notice>{/if}
{#if done}<Notice kind="done">Picture saved.</Notice>{/if}

<div class="ps-section">Name, bank and REP</div>
<InfoRow label="Driver Name" value={name} />
<InfoRow label="Bank" value={profile?.bank?.formatted ?? "—"} />
<InfoRow
  label="REP Level"
  value={profile?.reputation?.level != null ? String(profile.reputation.level) : "—"}
/>
<Notice
  >Coming in a future update: changing your name (up to 16 characters), bank and REP. They live in
  your save, and your server cannot edit them yet.</Notice
>

<style>
  .preview {
    display: flex;
    align-items: center;
    gap: 18px;
    padding: 6px 18px 10px;
  }
  .caption {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 15px;
    color: var(--ps-soft);
  }
  .who {
    font-size: 20px;
    color: var(--ps-text);
  }
  .buttons {
    display: flex;
    gap: 14px;
    padding: 16px 18px 4px;
  }
</style>
