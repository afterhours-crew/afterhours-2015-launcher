<script lang="ts">
  import type { Snippet } from "svelte";
  import Glyph from "./Glyph.svelte";
  import { navScope } from "./focus";
  import { portal } from "./portal";
  import "./console.css";

  // A wait, as the console's "Connecting to the internet…": a centred panel
  // with the steps drawn as icons and dots between them, a line of text, and
  // "◯ Cancel" under it. Circle cancels.
  let { text, onCancel, steps }: { text: string; onCancel: () => void; steps?: Snippet } = $props();
</script>

<div class="ps-layer" use:portal>
  <div class="ps-scrim" role="presentation"></div>
  <div
    class="wrap"
    role="alertdialog"
    aria-label={text}
    aria-busy="true"
    use:navScope={{ onBack: onCancel }}
  >
    <div class="ps-panel box">
      <div class="steps" aria-hidden="true">
        {#if steps}{@render steps()}{/if}
        <span class="dots"><span></span><span></span><span></span></span>
      </div>
      <p>{text}</p>
    </div>
    <button type="button" class="cancel" data-nav onclick={onCancel}
      ><Glyph kind="circle" /> Cancel</button
    >
  </div>
</div>

<style>
  .wrap {
    position: fixed;
    z-index: 51;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 10px;
  }
  .box {
    width: 480px;
    padding: 34px 24px 30px;
    box-sizing: border-box;
    text-align: center;
    border-radius: 6px;
  }
  .steps {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 36px;
    color: var(--ps-text);
  }
  .dots {
    display: flex;
    gap: 8px;
  }
  .dots span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #fff;
    animation: pulse 1.2s ease-in-out infinite;
  }
  .dots span:nth-child(2) {
    animation-delay: 0.2s;
  }
  .dots span:nth-child(3) {
    animation-delay: 0.4s;
  }
  @keyframes pulse {
    0%,
    100% {
      opacity: 0.25;
    }
    50% {
      opacity: 1;
    }
  }
  p {
    margin: 26px 0 0;
    font-size: 17px;
  }
  .cancel {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 10px;
    border-radius: var(--ps-radius);
    color: var(--ps-text);
    font-size: 14px;
  }
  .cancel:focus {
    background: var(--ps-focus-fill);
  }
  @media (prefers-reduced-motion: reduce) {
    .dots span {
      animation: none;
      opacity: 0.8;
    }
  }
</style>
