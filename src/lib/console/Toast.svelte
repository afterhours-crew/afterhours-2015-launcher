<script lang="ts">
  import "./console.css";

  // A notification, as the console's: a small card at the top right that
  // slides in and goes away by itself after a few seconds.
  let { title, text, onGone }: { title: string; text: string; onGone: () => void } = $props();

  $effect(() => {
    const timer = setTimeout(onGone, 4000);
    return () => clearTimeout(timer);
  });
</script>

<div class="ps-panel toast" role="status">
  <span class="mark" aria-hidden="true"></span>
  <span class="time" aria-hidden="true"></span>
  <span class="words">
    <span class="title">{title}</span>
    <span class="text">{text}</span>
  </span>
</div>

<style>
  .toast {
    position: fixed;
    z-index: 60;
    top: 24px;
    right: 24px;
    width: 340px;
    padding: 14px 16px;
    box-sizing: border-box;
    display: flex;
    gap: 12px;
    border-radius: 8px;
    animation: slide 420ms var(--ps-spring);
    overflow: hidden;
  }
  @keyframes slide {
    from {
      opacity: 0;
      transform: translateX(60px);
    }
  }
  .time {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 2px;
    width: 100%;
    background: rgba(255, 255, 255, 0.5);
    transform-origin: left;
    animation: left 4s linear both;
  }
  @keyframes left {
    to {
      transform: scaleX(0);
    }
  }
  .mark {
    flex: 0 0 auto;
    width: 36px;
    height: 36px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.14);
  }
  .words {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .title {
    font-size: 15px;
    font-weight: 600;
  }
  .text {
    font-size: 13px;
    color: var(--ps-soft);
  }
  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }
  }
</style>
