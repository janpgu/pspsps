<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';

  const reduced = new MediaQuery('(prefers-reduced-motion: reduce)');
  const stars = [
    [23, 21],
    [73, 9],
    [20, 34],
    [75, 24],
    [70, 37],
    [25, 10],
    [93, 18],
    [15, 17],
  ];
  let face: SVGGElement;
  let angle = $state(-0.95);

  function follow(event: PointerEvent) {
    if (reduced.current || event.pointerType === 'touch') return;
    const rect = face.getBoundingClientRect();
    if (rect.bottom < 0) return;
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    angle = Math.atan2(y, x) + (22 * Math.PI) / 180;
  }
</script>

<svelte:window onpointermove={follow} />
<div class="sky" aria-hidden="true">
  {#each stars as [x, y], i}
    <i class="spark" style:--x={x + '%'} style:top={y + '%'} style:animation-delay={-i * 0.83 + 's'}
    ></i>
  {/each}
</div>
<div class="landscape" aria-hidden="true">
  <svg class="cat" viewBox="0 0 1440 900" fill="#110c19">
    <defs>
      <linearGradient id="rim" x2="1" y2="0">
        <stop stop-color="#99448f" />
        <stop offset="1" stop-color="#512264" />
      </linearGradient>
    </defs>
    <path
      d="M1198 705C1082 713 1090 626 1140 548C1182 482 1124 487 1103 520"
      stroke="#110c19"
      stroke-width="31"
      stroke-linecap="round"
      fill="none"
    />
    <path
      d="M1162 719C1118 696 1146 610 1205 589L1274 594Q1341 715 1265 730L1190 732Z"
      fill="url(#rim)"
    />
    <path d="M1172 723C1126 699 1151 620 1212 593L1276 594Q1337 712 1266 730Q1199 739 1172 723Z" />
    <path
      d="M1202 664Q1221 676 1224 724Q1218 736 1215 713ZM1272 663Q1277 687 1262 725L1256 724Z"
      fill="#532462"
    />
    {#each [1217, 1260] as x}
      <g transform={'translate(' + x + ' 729)'}>
        <path d="M-16 3C-18-15 13-16 15 1Q7 6-16 3" fill="#26132e" />
        <path d="M-6 4Q-7-1-3-3L-2 4M4 4Q3 0 6-3L8 4" />
      </g>
    {/each}
    <g transform="translate(1256 569) rotate(-22)">
      <path
        d="M-77-7Q-80-32-66-86Q-60-99-31-54Q0-60 28-53Q59-86 67-79Q78-66 77-8C93 72-76 83-77-7Z"
        fill="url(#rim)"
      />
      <path
        d="M-74-8Q-74-46-63-87Q-57-90-31-49Q0-54 29-48Q62-84 67-78Q78-53 77-7C94 71-80 86-74-8Z"
      />
      <g bind:this={face}>
        {#each [-29, 29] as x, i}
          <g transform={'translate(' + x + ' 0) scale(' + (i ? 0.89 : 1) + ')'}>
            <g class="iris">
              <ellipse rx="24" ry="21" fill="#ffce64" />
              <circle cx={10 * Math.cos(angle)} cy={8 * Math.sin(angle)} r="12" />
            </g>
          </g>
        {/each}
      </g>
      <g stroke="#ffe1b4" stroke-width="3.4" fill="none" stroke-linecap="round">
        <path d="M-8 22Q-7 29 0 24Q7 29 8 22" />
        <path
          d="M-65 3Q-83-8-98-6M-63 12Q-86 8-99 15M-62 20Q-79 22-91 32M67 1Q81-9 96-9M65 10Q85 5 99 10M63 19Q80 19 92 28"
        />
      </g>
    </g>
  </svg>
</div>

<style>
  .sky {
    position: absolute;
    inset: 0;
    width: var(--stage);
    margin-inline: auto;
    z-index: -2;
    pointer-events: none;
  }
  .cat {
    width: var(--stage);
    height: 100%;
    margin-inline: auto;
  }
  .iris {
    animation: blink 7.7s ease infinite;
  }
  @keyframes blink {
    0%,
    53%,
    56%,
    100% {
      clip-path: inset(0) fill-box;
    }
    54.5% {
      clip-path: inset(48% 0) fill-box;
    }
  }
  i {
    position: absolute;
    left: var(--x);
    font-size: clamp(11px, calc(var(--stage) * 0.011), 36px);
    animation: pulse 3.8s ease-in-out infinite alternate;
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
    i:nth-of-type(n + 5) {
      display: none;
    }
    i:nth-of-type(even) {
      left: 94%;
    }
    i:nth-of-type(odd) {
      left: 4%;
    }
  }
</style>
