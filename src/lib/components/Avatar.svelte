<script lang="ts">
  import { TILE, identicon, type Tile } from "$lib/state/identicon";

  // A driver's picture: an abstract mark drawn from their name (identicon.ts)
  // in shades of their chosen colour, cut to a circle, with no background. The same name
  // always gives the same mark; the colour is the one picked under Edit
  // Driver. The left half is drawn, then mirrored onto the right.
  let {
    name,
    color = "style",
    size = 34,
    ring,
  }: { name: string; color?: string | null; size?: number; ring?: "online" | "host" } = $props();
  const COLORS = ["style", "speed", "build", "crew", "outlaw", "peach"];
  let fill = $derived(COLORS.includes(color ?? "") ? `var(--${color})` : "var(--style)");
  let icon = $derived(identicon(name));
  // Each picture's own clip id, so several on a page do not share one.
  const id = `avatar-${Math.random().toString(36).slice(2, 9)}`;

  /** Each kind drawn in its tile at turn 0; the tile turns about its centre. */
  function shape(t: Tile): string {
    const { x, y } = t;
    const s = TILE;
    switch (t.kind) {
      case "quarter": // a quarter circle from the tile's top-left corner
        return `M${x} ${y} H${x + s} A${s} ${s} 0 0 1 ${x} ${y + s} Z`;
      case "half": // a half circle on the tile's top edge
        return `M${x} ${y} H${x + s} A${s / 2} ${s / 2} 0 0 1 ${x} ${y} Z`;
      case "triangle": // the tile's top-left half
        return `M${x} ${y} H${x + s} L${x} ${y + s} Z`;
      case "square":
        return `M${x} ${y} H${x + s} V${y + s} H${x} Z`;
      case "dot": {
        const r = s * 0.32;
        const cx = x + s / 2;
        const cy = y + s / 2;
        return `M${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
      }
    }
  }
</script>

<svg
  class="avatar {ring ?? ''}"
  width={size}
  height={size}
  viewBox="0 0 100 100"
  aria-hidden="true"
  style="--fill: {fill}"
>
  {#snippet half()}
    {#each icon.tiles as t, i (i)}
      <path
        class={t.shade}
        d={shape(t)}
        transform="rotate({t.turn * 90} {t.x + TILE / 2} {t.y + TILE / 2})"
      />
    {/each}
  {/snippet}
  <defs>
    <clipPath id="{id}-round"><circle cx="50" cy="50" r="50" /></clipPath>
  </defs>
  <g clip-path="url(#{id}-round)">
    <g>{@render half()}</g>
    <g transform="translate(100 0) scale(-1 1)">{@render half()}</g>
  </g>
</svg>

<style>
  .avatar {
    flex: 0 0 auto;
    display: block;
    border-radius: 50%;
  }
  .base {
    fill: var(--fill);
  }
  .light {
    fill: color-mix(in srgb, var(--fill) 50%, white);
  }
  .dark {
    fill: color-mix(in srgb, var(--fill) 62%, black);
  }
  .online {
    filter: drop-shadow(0 0 3px var(--crew));
  }
  .host {
    filter: drop-shadow(0 0 3px var(--ink));
  }
</style>
