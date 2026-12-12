<script lang="ts">
  import { tick } from "svelte";
  import IconCheck from "@tabler/icons-svelte/icons/check";
  import { highlight } from "./focus";
  import "./console.css";

  let {
    label,
    items,
    selected,
    oninspect,
    focusOnOpen = false,
    disabled = false,
  }: {
    label: string;
    items: { id: string; label: string; status: string; current: boolean; done: boolean }[];
    selected: string;
    oninspect: (id: string) => void;
    focusOnOpen?: boolean;
    disabled?: boolean;
  } = $props();

  function enter(list: HTMLElement) {
    if (!focusOnOpen) return;
    // The parent navigation scope schedules its initial highlight on mount.
    // Queue ours after that scope is installed, including when records arrive later.
    void tick().then(() =>
      requestAnimationFrame(() => {
        if (list.isConnected) highlight(list.querySelector<HTMLElement>("[aria-current=step]"));
      }),
    );
  }
</script>

<ol aria-label={label} data-nav-group use:enter>
  {#each items as item (item.id)}
    <li class:done={item.done} class:current={item.current}>
      <button
        type="button"
        class="ps-row ps-hl"
        class:selected={item.id === selected}
        data-nav
        aria-current={item.current ? "step" : undefined}
        {disabled}
        onfocus={() => oninspect(item.id)}
        onclick={() => oninspect(item.id)}
      >
        <span class="point" aria-hidden="true"
          >{#if item.done}<IconCheck size={12} />{/if}</span
        >
        <span class="title">{item.label}</span>
        <span class="status">{item.status}</span>
      </button>
    </li>
  {/each}
</ol>

<style>
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    position: relative;
  }
  li:not(:last-child)::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 18px;
    width: 1px;
    height: 100%;
    background: var(--ps-line);
  }
  button {
    width: 100%;
    position: relative;
    gap: 12px;
    padding: 9px 10px;
    text-align: left;
  }
  .selected {
    background: rgba(255, 255, 255, 0.07);
  }
  .point {
    flex: 0 0 17px;
    height: 17px;
    border: 1px solid var(--ps-soft);
    border-radius: 50%;
    background: var(--graphite-raised);
    display: grid;
    place-items: center;
  }
  .done .point {
    background: var(--status-ready);
    color: var(--graphite);
    border-color: transparent;
  }
  .current .point {
    outline: 2px solid var(--ps-text);
    outline-offset: 2px;
  }
  .title {
    flex: 1;
  }
  .status {
    font-size: 13px;
    color: var(--ps-soft);
  }
</style>
