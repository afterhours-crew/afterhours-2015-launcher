<script lang="ts">
  // The console's settings background: dark grey-blue, a soft beam of light
  // from the top left that drifts slowly, and floating light particles (as
  // behind the PS5's Power Options screen). Seeded, so it looks the same
  // each time. Fills its positioned parent; sits behind everything. `over`
  // lays it over a game's art, faded, so the art shows through.
  let { over = false }: { over?: boolean } = $props();
  const PARTICLES = Array.from({ length: 26 }, (_, i) => {
    const r = (n: number) => (((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
    return {
      left: r(1) * 100,
      top: 30 + r(2) * 70,
      size: 2 + r(3) * 5,
      blur: r(4) * 2.5,
      duration: 14 + r(5) * 12,
      delay: -r(6) * 26,
      warm: r(7) > 0.45,
    };
  });
</script>

<div class="backdrop" class:over aria-hidden="true">
  <div class="beam"></div>
  <div class="particles">
    {#each PARTICLES as p, i (i)}
      <span
        class:warm={p.warm}
        style="left: {p.left}%; top: {p.top}%; width: {p.size}px; height: {p.size}px; filter: blur({p.blur}px); animation-duration: {p.duration}s; animation-delay: {p.delay}s"
      ></span>
    {/each}
  </div>
</div>

<style>
  .backdrop {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    background:
      radial-gradient(ellipse 70% 90% at 12% -10%, rgba(255, 255, 255, 0.13), rgba(0, 0, 0, 0) 60%),
      linear-gradient(180deg, #24262c 0%, #17181c 100%);
  }
  /* Over a game's art: the same light, the slate let through. */
  .backdrop.over {
    background:
      radial-gradient(ellipse 70% 90% at 12% -10%, rgba(255, 255, 255, 0.1), rgba(0, 0, 0, 0) 60%),
      linear-gradient(
        90deg,
        rgba(23, 24, 28, 0.86) 0%,
        rgba(23, 24, 28, 0.74) 55%,
        rgba(23, 24, 28, 0.55) 100%
      );
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
  }
  .beam {
    position: absolute;
    inset: -10%;
    background: linear-gradient(
      115deg,
      rgba(255, 255, 255, 0.06) 0%,
      rgba(255, 255, 255, 0) 30%,
      rgba(255, 255, 255, 0.04) 34%,
      rgba(255, 255, 255, 0) 45%
    );
    animation: drift 30s ease-in-out infinite alternate;
  }
  @keyframes drift {
    to {
      transform: translate(3%, 2%) rotate(1.5deg);
    }
  }
  .particles {
    position: absolute;
    inset: 0;
  }
  .particles span {
    position: absolute;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.55);
    opacity: 0;
    animation-name: float;
    animation-timing-function: ease-in-out;
    animation-iteration-count: infinite;
  }
  .particles span.warm {
    background: rgba(255, 196, 120, 0.6);
  }
  @keyframes float {
    0% {
      opacity: 0;
      transform: translate(0, 0);
    }
    20% {
      opacity: 0.8;
    }
    80% {
      opacity: 0.5;
    }
    100% {
      opacity: 0;
      transform: translate(24px, -90px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .beam,
    .particles span {
      animation: none;
    }
    .particles span {
      opacity: 0.3;
    }
  }
</style>
