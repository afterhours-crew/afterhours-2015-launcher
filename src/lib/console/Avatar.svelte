<script lang="ts">
  import { toSvg } from "jdenticon";
  import { avatarConfig } from "./avatar";

  // Uploaded portraits and generated identicons share the same circular frame.
  let {
    name,
    color = "style",
    size = 34,
    src = null,
    ring,
  }: {
    src?: string | null;
    name: string;
    color?: string | null;
    size?: number;
    ring?: "online" | "host";
  } = $props();
</script>

<span class="avatar {ring ?? ''}" aria-hidden="true" style="width: {size}px; height: {size}px">
  {#if src}<img {src} alt="" />{:else}{@html toSvg(
      name.trim().toLowerCase() || "driver",
      size,
      avatarConfig(color),
    )}{/if}
</span>

<style>
  .avatar {
    flex: 0 0 auto;
    display: inline-block;
    border-radius: 50%;
    overflow: hidden;
  }
  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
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
