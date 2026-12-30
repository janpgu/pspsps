<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import scene from './assets/observatory.webp';

  const reduced = new MediaQuery('(prefers-reduced-motion: reduce)');
  const stars = [
    [25, 15],
    [72, 9],
    [22, 38],
    [75, 24],
    [71, 41],
    [27, 8],
    [93, 18],
    [15, 17],
  ];
  let art: HTMLDivElement;
  let angle = $state(-0.95);

  function follow(event: PointerEvent) {
    if (reduced.current || event.pointerType === 'touch') return;
    const rect = art.getBoundingClientRect();
    if (rect.bottom < 0 || event.clientY > rect.bottom) return;
    const x = event.clientX - rect.left - rect.width * 0.873;
    const y = event.clientY - rect.top - rect.height * 0.63;
    // The eyes in the illustration are tilted 22 degrees.
    angle = Math.atan2(y, x) + (22 * Math.PI) / 180;
  }
</script>

<svelte:window onpointermove={follow} />
<div class="art" bind:this={art} aria-hidden="true">
  <img src={scene} alt="" width="1586" height="992" fetchpriority="high" />
  {#if !reduced.current}
    <svg viewBox="0 0 1586 992">
      <g transform="rotate(-22 1385 625)">
        {#each [1353, 1416] as x, i}
          <g transform={'translate(' + x + ' 627) scale(' + (i ? 0.87 : 1) + ')'}>
            <ellipse rx="31" ry="27" fill="#130e19" />
            <g class="iris">
              <ellipse rx="27" ry="23" fill="#f9ca63" />
              <circle cx={12 * Math.cos(angle)} cy={9 * Math.sin(angle)} r="13" fill="#100c15" />
            </g>
          </g>
        {/each}
      </g>
    </svg>
  {/if}
</div>
<div class="sky" aria-hidden="true"></div>
{#each stars as [x, y], i}
  <i
    class="spark"
    aria-hidden="true"
    style:--x={x + '%'}
    style:top={y + '%'}
    style:animation-delay={-i * 0.83 + 's'}
  >
  </i>
{/each}

<style>
  .art {
    position: absolute;
    inset: auto 0 0;
    aspect-ratio: 1586/992;
    pointer-events: none;
    z-index: -1;
    mask-image: linear-gradient(black 90%, transparent);
  }
  .art svg,
  .art img {
    position: absolute;
    width: 100%;
    height: 100%;
    inset: 0;
  }
  /* Anchor the stars to the top when a short viewport crops the landscape. */
  @media (min-width: 801px) {
    .sky {
      position: absolute;
      inset: 0 0 auto;
      height: clamp(0px, 100% - 32vw, 22vw);
      background: url('./assets/observatory.webp') center top / 100% auto no-repeat;
      mask-image: linear-gradient(black 55%, transparent);
      z-index: -1;
    }
  }
  .iris {
    animation: blink 7.7s ease infinite;
  }
  @keyframes blink {
    0%,
    53%,
    56%,
    100% {
      transform: scaleY(1);
    }
    54.5% {
      transform: scaleY(0.04);
    }
  }
  i {
    left: var(--x);
    position: absolute;
    pointer-events: none;
    color: var(--gold);
    font-size: clamp(11px, 1.25vw, 24px);
    animation: pulse 3.8s ease-in-out infinite alternate;
    z-index: -1;
  }
  @keyframes pulse {
    0%,
    22% {
      opacity: 0.15;
      transform: scale(0.62);
    }
    84%,
    100% {
      opacity: 0.96;
      transform: scale(1.16);
    }
  }
  @media (max-width: 800px) {
    .art {
      mask-image: linear-gradient(transparent, black 38%, black 90%, transparent);
    }
    i:nth-of-type(even) {
      left: 94%;
    }
    i:nth-of-type(odd) {
      left: 5%;
    }
  }
</style>
