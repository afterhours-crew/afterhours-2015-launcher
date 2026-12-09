<script lang="ts">
  import type { Snippet } from "svelte";
  import Button from "./Button.svelte";
  import { navScope } from "./focus";
  import { portal } from "./portal";
  import "./console.css";

  // A dialog: a centred dark panel with a title, its text and its buttons.
  // The highlight stays inside until it closes; Circle cancels.
  let {
    title,
    buttons,
    onCancel,
    children,
  }: {
    title: string;
    buttons: { label: string; action: () => void }[];
    onCancel: () => void;
    children?: Snippet;
  } = $props();
</script>

<div class="ps-layer" use:portal>
  <div class="ps-scrim" role="presentation"></div>
  <div
    class="ps-panel dialog"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    use:navScope={{ onBack: onCancel }}
  >
    <h2>{title}</h2>
    {#if children}<div class="body">{@render children()}</div>{/if}
    <div class="buttons">
      {#each buttons as b (b.label)}<Button label={b.label} onclick={b.action} />{/each}
    </div>
  </div>
</div>

<style>
  .dialog {
    position: fixed;
    z-index: 51;
    left: 50%;
    top: 50%;
    width: 560px;
    transform: translate(-50%, -50%);
    padding: 30px 34px 28px;
    box-sizing: border-box;
    animation: dialog-in 220ms var(--ps-ease);
  }
  @keyframes dialog-in {
    from {
      opacity: 0;
      transform: translate(-50%, -50%) scale(0.94);
    }
  }
  .buttons {
    animation: ps-rise 260ms var(--ps-ease) 80ms both;
  }
  h2 {
    margin: 0;
    font-size: 24px;
    font-weight: 400;
  }
  .body {
    margin-top: 14px;
    font-size: 16px;
    line-height: 1.5;
    color: var(--ps-soft);
  }
  .buttons {
    margin-top: 28px;
    display: flex;
    justify-content: center;
    gap: 14px;
  }
</style>
