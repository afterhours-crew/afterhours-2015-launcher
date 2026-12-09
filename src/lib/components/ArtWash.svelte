<script lang="ts">
  import { fade } from "svelte/transition";
  import { reducedMotion } from "$lib/state/motion";

  // A game's cover laid softly over the console background: large,
  // blurred and faint on the right of the window, from its top to its
  // bottom, fading out towards the left. It fades in and out as it comes
  // and goes. Fills its positioned parent.
  let { src }: { src: string } = $props();
  const still = reducedMotion();
</script>

{#key src}
  <div class="wash" aria-hidden="true" transition:fade={{ duration: still ? 0 : 450 }}>
    <img {src} alt="" />
  </div>
{/key}

<style>
  .wash {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    /* Only sideways: full strength on the right, gone by the left third. */
    -webkit-mask-image: linear-gradient(90deg, transparent 22%, #000 72%);
    mask-image: linear-gradient(90deg, transparent 22%, #000 72%);
  }
  /* Past the window's edges, so the blur never shows an edge of its own. */
  img {
    position: absolute;
    top: -80px;
    bottom: -80px;
    right: -80px;
    width: 70%;
    height: calc(100% + 160px);
    object-fit: cover;
    object-position: 50% 30%;
    opacity: 0.34;
    filter: blur(26px) saturate(1.15);
  }
</style>
