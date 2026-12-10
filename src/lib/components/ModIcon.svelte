<script lang="ts">
  import { toSvg, type JdenticonConfig } from "jdenticon";

  // A mod's picture: the icon its author put in the mod file, or else an
  // identicon of its name (jdenticon, as drivers' pictures are), so every
  // mod has its own picture. The same name always gives the same pattern;
  // its hue comes from the name too. The identicon sits on the soft top-lit
  // gradient of the console's surfaces (notifications, the home strip's tiles).
  let {
    icon,
    name,
    size = null,
  }: {
    /** The mod's own icon, as a `data:` address. */
    icon: string | null | undefined;
    name: string;
    /** Pixels; `null` fills the box it is placed in. */
    size?: number | null;
  } = $props();

  const CONFIG: JdenticonConfig = {
    lightness: { color: [0.5, 0.78], grayscale: [0.62, 0.86] },
    saturation: { color: 0.75, grayscale: 0.3 },
    backColor: "#0000",
    padding: 0.14,
  };
  // Drawn at a fixed size and scaled by its box: the SVG keeps its viewBox.
  let svg = $derived(icon ? "" : toSvg(name.trim().toLowerCase() || "mod", 120, CONFIG));
</script>

<span
  class="mod-icon"
  class:identicon={!icon}
  aria-hidden="true"
  style={size ? `width: ${size}px; height: ${size}px` : undefined}
  >{#if icon}<img src={icon} alt="" />{:else}{@html svg}{/if}</span
>

<style>
  .mod-icon {
    display: block;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }
  .identicon {
    background: var(--ps-surface);
  }
  .mod-icon img,
  .mod-icon :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
