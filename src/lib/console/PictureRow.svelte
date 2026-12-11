<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import "./console.css";

  // An item with a picture, as the console's game page shows a trophy
  // ("Last trophy") and Manage Game Content an add-on: a small square
  // picture, the name, and one grey line under it; no card or background,
  // the focus outline as on any row. Sizes follow the console's proportions
  // at the row font: picture 2.65 x the name's size, the gap 1.35 x. It
  // keeps the row padding, so pictures line up with the rows' text. Place
  // several in a grid, two to a row. Cross (Enter) or a click runs it.
  let {
    title,
    picture,
    children,
    ...rest
  }: {
    title: string;
    /** The square picture; it fills a 40 px box. */
    picture: Snippet;
    /** The grey line under the name. */
    children?: Snippet;
  } & Omit<HTMLButtonAttributes, "title" | "children" | "class" | "type"> = $props();
</script>

<button type="button" class="item ps-hl" data-nav {...rest}>
  <span class="art">{@render picture()}</span>
  <span class="info">
    <span class="name">{title}</span>
    {#if children}<span class="line">{@render children()}</span>{/if}
  </span>
</button>

<style>
  .item {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 20px;
    padding: var(--ps-row-pad);
    border-radius: var(--ps-radius);
    color: var(--ps-text);
    text-align: left;
    background: transparent;
  }
  .art {
    flex: 0 0 auto;
    width: 40px;
    height: 40px;
    border-radius: var(--ps-radius);
    overflow: hidden;
    display: grid;
    place-items: center;
  }
  .info {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .name {
    font-size: var(--ps-row-font);
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .line {
    font-size: var(--ps-value-font);
    line-height: 1.3;
    color: var(--ps-soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
