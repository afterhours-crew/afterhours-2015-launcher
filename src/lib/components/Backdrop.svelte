<script lang="ts">
  // Behind every view. A game's views sit on its art (GameModule.art), with a heavy
  // flat dim (`dim`) where panels need to read; the setup darkens toward the
  // edges (`radial`).
  //
  // The console home (`ambient`) runs a slow, looping abstract animation:
  // soft colour fields drifting over the floor. When the selected tile is a
  // game with art, its photo fades in over the animation and fades out again
  // when the selection moves on. The home shades from the left (`side`),
  // where its title sits. Reduced motion keeps the fields still.
  let {
    dim = false,
    radial = false,
    side = false,
    ambient = false,
    band = false,
    art = null,
    tint = null,
    hub = false,
  }: {
    dim?: boolean;
    radial?: boolean;
    side?: boolean;
    /** The home's abstract animation, under any art. */
    ambient?: boolean;
    /** A game's page: its art only in a band across the top, slate below. */
    band?: boolean;
    /** The game's art, a picture's address; none leaves the floor. */
    art?: string | null;
    /** "r,g,b": a glow in the selected game's colour. */
    tint?: string | null;
    /** A game's hub is open on the home: darken toward the bottom. */
    hub?: boolean;
  } = $props();

  // The picture stays in place while it fades out, after the art is gone.
  // svelte-ignore state_referenced_locally
  let photo = $state(art);
  $effect(() => {
    if (art) photo = art;
  });
</script>

<div class="backdrop" class:band aria-hidden="true">
  {#if ambient}
    <div class="ambient">
      <span class="field one"></span>
      <span class="field two"></span>
      <span class="field three"></span>
      <span class="sweep"></span>
    </div>
  {/if}
  <div
    class="photo"
    class:shown={art !== null}
    style:background-image={photo ? `url(${photo})` : undefined}
  ></div>
  {#if tint}<div class="glow" style="--tint: {tint}"></div>{/if}
  <div class="shade" class:dim class:radial class:side></div>
  <div class="hub-shade" class:shown={hub}></div>
</div>

<style>
  .backdrop {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background-color: var(--floor);
  }
  .photo {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: 46% 58%;
    opacity: 0;
    transition: opacity 700ms ease-out;
  }
  .photo.shown {
    opacity: 1;
  }
  /* A game's page (the console design's game page): the art fills a band
     across the top, behind the top row; the page below is slate. */
  .band {
    background-color: #282b33;
  }
  .band .photo {
    bottom: auto;
    height: 246px;
  }
  .band .photo::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(0deg, rgba(10, 11, 15, 0.45), rgba(10, 11, 15, 0.1) 60%);
  }
  .band .shade {
    display: none;
  }

  /* Three soft colour fields, each a radial gradient (no blur filter, so the
     animation only moves layers), drifting on loops of different lengths so
     the picture never quite repeats; one faint band of light sweeps across. */
  .ambient {
    position: absolute;
    inset: 0;
  }
  .field {
    position: absolute;
    width: 70vmax;
    height: 70vmax;
    border-radius: 50%;
    will-change: transform;
  }
  .one {
    left: -10vmax;
    top: -25vmax;
    background: radial-gradient(circle, rgba(27, 163, 230, 0.55), rgba(27, 163, 230, 0) 65%);
    animation: drift-one 26s ease-in-out infinite alternate;
  }
  .two {
    right: -20vmax;
    top: 5vmax;
    background: radial-gradient(circle, rgba(169, 130, 255, 0.5), rgba(169, 130, 255, 0) 65%);
    animation: drift-two 34s ease-in-out infinite alternate;
  }
  .three {
    left: 20vmax;
    bottom: -40vmax;
    background: radial-gradient(circle, rgba(255, 122, 26, 0.3), rgba(255, 122, 26, 0) 65%);
    animation: drift-three 41s ease-in-out infinite alternate;
  }
  .sweep {
    position: absolute;
    inset: -50% -10%;
    background: linear-gradient(
      105deg,
      rgba(255, 255, 255, 0) 42%,
      rgba(255, 255, 255, 0.07) 50%,
      rgba(255, 255, 255, 0) 58%
    );
    animation: sweep 18s linear infinite;
    will-change: transform;
  }
  @keyframes drift-one {
    from {
      transform: translate(0, 0) scale(1);
    }
    to {
      transform: translate(28vmax, 18vmax) scale(1.25);
    }
  }
  @keyframes drift-two {
    from {
      transform: translate(0, 0) scale(1.1);
    }
    to {
      transform: translate(-30vmax, 14vmax) scale(0.85);
    }
  }
  @keyframes drift-three {
    from {
      transform: translate(0, 0) scale(0.9);
    }
    to {
      transform: translate(22vmax, -20vmax) scale(1.2);
    }
  }
  @keyframes sweep {
    from {
      transform: translateX(-60%);
    }
    to {
      transform: translateX(60%);
    }
  }

  .glow {
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse 65% 60% at 78% 45%,
      rgba(var(--tint), 0.25),
      rgba(0, 0, 0, 0) 70%
    );
  }
  .shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(0deg, var(--shade) 0%, rgba(14, 12, 17, 0) 40%);
  }
  .shade.dim {
    background:
      linear-gradient(0deg, var(--shade) 0%, rgba(14, 12, 17, 0) 30%),
      linear-gradient(var(--shade-dim), var(--shade-dim));
  }
  .shade.side {
    background:
      linear-gradient(rgba(8, 8, 11, 0.3), rgba(8, 8, 11, 0.3)),
      linear-gradient(0deg, var(--shade) 0%, rgba(14, 12, 17, 0) 40%),
      linear-gradient(90deg, rgba(8, 8, 11, 0.8) 0%, rgba(8, 8, 11, 0.4) 44%, rgba(8, 8, 11, 0) 78%);
  }
  /* In a game's hub the art stays bright at the top and darkens toward the
     cards and on under the key hints to the window's bottom edge; it fades
     in and out with the hub. */
  .hub-shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(0, 0, 0, 0) 30%, rgba(0, 0, 0, 0.55));
    opacity: 0;
    transition: opacity 360ms var(--ps-ease);
  }
  .hub-shade.shown {
    opacity: 1;
  }
  .shade.radial {
    background: radial-gradient(
      ellipse 60% 70% at 50% 50%,
      rgba(14, 12, 17, 0.35) 0%,
      rgba(14, 12, 17, 0.85) 100%
    );
  }

  @media (prefers-reduced-motion: reduce) {
    .field,
    .sweep {
      animation: none;
    }
    .photo,
    .hub-shade {
      transition: none;
    }
  }
</style>
