<script lang="ts">
  import garage from "$lib/../assets/backdrops/garage-home.jpg";
  // The garage is home for Need for Speed. Every other view adds a heavy flat
  // dim so panels and text read; the first run darkens toward the edges
  // instead. The console home (`side`) shades from the left, where the title
  // sits, and glows in the selected game's colour; a game without art is a
  // tinted floor.
  let {
    dim = false,
    radial = false,
    side = false,
    art = "garage",
    tint = null,
  }: {
    dim?: boolean;
    radial?: boolean;
    side?: boolean;
    art?: "garage" | null;
    /** "r,g,b": the glow behind the console home. */
    tint?: string | null;
  } = $props();
</script>

<div
  class="art"
  style:background-image={art === "garage" ? `url(${garage})` : "none"}
  aria-hidden="true"
>
  {#if tint}<div class="glow" style="--tint: {tint}"></div>{/if}
  <div class="shade" class:dim class:radial class:side></div>
</div>

<style>
  .art {
    position: absolute;
    inset: 0;
    background-color: var(--floor);
    background-size: cover;
    background-position: 46% 58%;
  }
  .glow {
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse 65% 60% at 78% 45%,
      rgba(var(--tint), 0.3),
      rgba(0, 0, 0, 0) 70%
    );
    transition: background 300ms ease-out;
  }
  .shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(0deg, var(--shade) 0%, rgba(14, 12, 17, 0) 40%);
  }
  .shade.dim {
    background:
      linear-gradient(0deg, var(--shade) 0%, rgba(14, 12, 17, 0) 30%),
      linear-gradient(var(--shade-dim), var(--shade-dim));
  }
  .shade.side {
    background:
      linear-gradient(0deg, var(--shade) 0%, rgba(14, 12, 17, 0) 40%),
      linear-gradient(
        90deg,
        rgba(8, 8, 11, 0.92) 0%,
        rgba(8, 8, 11, 0.6) 44%,
        rgba(8, 8, 11, 0.05) 78%
      );
  }
  .shade.radial {
    background: radial-gradient(
      ellipse 60% 70% at 50% 50%,
      rgba(14, 12, 17, 0.35) 0%,
      rgba(14, 12, 17, 0.85) 100%
    );
  }
</style>
