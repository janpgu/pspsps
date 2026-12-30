<script lang="ts">
  let {
    full = false,
    index = -1,
    sleeping = false,
    blink = false,
  }: {
    full?: boolean;
    index?: number;
    sleeping?: boolean;
    blink?: boolean;
  } = $props();

  // Coordinates follow the two crops of the same illustration.
  const eyes = $derived(full ? 'translate(456.7 189)' : 'translate(733.8 81.5) scale(.457)');
  const gaze = $derived(Math.min(1, index / 6));
</script>

<div class="sky">
  {#if full}
    <img
      class="banner"
      src="/pspsps.webp"
      width="1456"
      height="464"
      alt="pspsps — Summon your shortcuts."
    />
  {:else}
    <img class="banner" src="/night.webp" width="1456" height="152" alt="" />
  {/if}
  <svg aria-hidden="true" viewBox={'0 0 1456 ' + (full ? 464 : 152)}>
    <g transform={eyes}>
      {#each [0, 1] as side}
        <g transform={side ? 'translate(56 -20) scale(.89)' : undefined}>
          <ellipse rx="25.5" ry="23.5" fill="#100d11" />
          {#if sleeping}
            <path
              d="M-17 0 Q0 16 17 0"
              fill="none"
              stroke="#ffdf81"
              stroke-width="5"
              stroke-linecap="round"
            />
          {:else}
            <g class={{ blink }}>
              <ellipse rx="23" ry="21" fill="#ffdb74" />
              <circle
                r="11.5"
                fill="#100d11"
                style:--x={index < 0 ? '6px' : (full ? 8 - gaze * 5 : -8 + gaze * 6) + 'px'}
                style:--y={index < 0 ? '-10px' : 3 + gaze * 6 + 'px'}
              />
            </g>
          {/if}
        </g>
      {/each}
      {#if sleeping}
        <g fill="#f3deff" font-weight="800" transform="translate(132 -43) rotate(-12)">
          <text font-size="35">z</text><text x="22" y="-19" font-size="44">z</text>
        </g>
      {/if}
    </g>
    <path class="star" d="M0 0l82 -26" stroke="#fff0ae" stroke-width="3" stroke-linecap="round" />
  </svg>
</div>

<style>
  .sky {
    position: relative;
    overflow: hidden;
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .star {
    opacity: 0;
  }
  circle {
    transform: translate(6px, -10px);
  }
  @media (prefers-reduced-motion: no-preference) {
    circle {
      transform: translate(var(--x), var(--y));
      transition: transform 150ms ease-out;
    }
    .blink {
      animation: blink 410ms ease-in-out;
    }
    .star {
      animation: shoot 19s 3s linear infinite;
    }
  }
  @keyframes blink {
    0%,
    35%,
    100% {
      transform: scaleY(1);
    }
    60% {
      transform: scaleY(0.04);
    }
  }
  @keyframes shoot {
    0% {
      transform: translate(400px, -10px);
      opacity: 0;
    }
    1% {
      opacity: 0.85;
    }
    3.5%,
    100% {
      transform: translate(18px, 111px);
      opacity: 0;
    }
  }
  @media (max-height: 480px) {
    :global(.overlay) .sky,
    :global(.detached) .sky {
      display: none;
    }
  }
</style>
