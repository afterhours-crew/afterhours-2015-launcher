<script lang="ts">
  import { stepValue } from "./nav";
  import { play } from "./sound";
  import "./console.css";

  // A slider row, as the console's "Volume (Speaker for Controller)": a thin
  // line with the filled part and a round knob. Cross starts adjusting it;
  // then left and right change the value and Cross or Circle finishes, so
  // the arrows move the highlight on as usual otherwise. A click or drag on
  // the line sets it directly.
  let {
    label,
    value = $bindable(0),
    min = 0,
    max = 10,
    step = 1,
    showValue = true,
  }: {
    label: string;
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    showValue?: boolean;
  } = $props();

  let track: HTMLSpanElement | undefined = $state();
  let adjusting = $state(false);
  let share = $derived((value - min) / (max - min));

  function keydown(event: KeyboardEvent) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      adjusting = !adjusting;
      play(adjusting ? "select" : "back");
      return;
    }
    if (!adjusting) return;
    if (event.key === "Escape" || event.key === "Backspace") {
      event.preventDefault();
      adjusting = false;
      play("back");
      return;
    }
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    // While adjusting, up and down stay on the slider too.
    if (event.key === "ArrowUp" || event.key === "ArrowDown") event.preventDefault();
    if (!delta) return;
    event.preventDefault();
    const next = stepValue(value, delta, min, max, step);
    play(next === value ? "edge" : "key");
    value = next;
  }

  function setFrom(event: PointerEvent) {
    if (!track) return;
    const r = track.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
    value = stepValue(min + t * (max - min), 0, min, max, step);
  }

  function down(event: PointerEvent) {
    setFrom(event);
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
</script>

<div
  class="ps-row ps-hl"
  data-nav
  tabindex="0"
  role="slider"
  aria-label={label}
  aria-valuemin={min}
  aria-valuemax={max}
  aria-valuenow={value}
  aria-valuetext="{value}{adjusting ? ', adjusting' : ''}"
  class:adjusting
  onkeydown={keydown}
  onblur={() => (adjusting = false)}
>
  <span class="ps-label">{label}</span>
  {#if showValue}{#key value}<span class="ps-value num">{value}</span>{/key}{/if}
  <span
    class="track"
    bind:this={track}
    role="presentation"
    onpointerdown={down}
    onpointermove={(e) => e.buttons === 1 && setFrom(e)}
  >
    <span class="fill" style="width: {share * 100}%"></span>
    <span class="knob" style="left: {share * 100}%"></span>
  </span>
</div>

<style>
  .num {
    animation: bump 180ms var(--ps-spring);
    min-width: 28px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .track {
    flex: 0 0 auto;
    position: relative;
    width: 220px;
    height: 22px;
    cursor: pointer;
  }
  .track::before,
  .fill {
    content: "";
    position: absolute;
    left: 0;
    top: 10px;
    height: 2px;
    border-radius: 1px;
  }
  .track::before {
    right: 0;
    background: rgba(255, 255, 255, 0.28);
  }
  .fill {
    background: #fff;
    transition: width 90ms var(--ps-ease);
  }
  @keyframes bump {
    40% {
      transform: scale(1.18);
    }
  }
  .knob {
    position: absolute;
    top: 5px;
    width: 12px;
    height: 12px;
    margin-left: -6px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.25);
    transition:
      left 90ms var(--ps-ease),
      transform 200ms var(--ps-spring),
      box-shadow 160ms var(--ps-ease);
  }
  .ps-row:focus .knob {
    box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.18);
  }
  /* Adjusting: the row's box turns solid and the knob grows a ring. */
  .ps-row.adjusting {
    border-color: #fff;
    background: rgba(255, 255, 255, 0.1);
  }
  .ps-row.adjusting .knob {
    transform: scale(1.35);
    box-shadow: 0 0 0 6px rgba(255, 255, 255, 0.22);
  }
</style>
