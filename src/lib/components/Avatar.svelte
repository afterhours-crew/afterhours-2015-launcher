<script lang="ts">
  import { toSvg } from "jdenticon";
  import { avatarConfig } from "$lib/state/avatar";

  // A driver's picture: an identicon of their name (jdenticon) in the hue of
  // their chosen colour, round, with no background (state/avatar.ts).
  let {
    name,
    color = "style",
    size = 34,
    ring,
  }: { name: string; color?: string | null; size?: number; ring?: "online" | "host" } = $props();
  let svg = $derived(toSvg(name.trim().toLowerCase() || "driver", size, avatarConfig(color)));
</script>

<span class="avatar {ring ?? ''}" aria-hidden="true" style="width: {size}px; height: {size}px"
  >{@html svg}</span
>

<style>
  .avatar {
    flex: 0 0 auto;
    display: inline-block;
    border-radius: 50%;
    overflow: hidden;
  }
  .avatar :global(svg) {
    display: block;
  }
  .online {
    box-shadow:
      0 0 0 2px rgba(18, 16, 21, 0.8),
      0 0 0 4px var(--crew);
  }
  .host {
    box-shadow:
      0 0 0 2px rgba(18, 16, 21, 0.8),
      0 0 0 4px var(--ink);
  }
</style>
