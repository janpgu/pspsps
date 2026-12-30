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
  let angle = $state(-2.2);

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
    <!-- Tail and back share the same silhouette at the ledge. -->
    <path
      d="M1150 718C1090 692 1086 631 1118 585C1136 555 1161 530 1149 515C1138 503 1120 517 1111 530C1096 547 1080 529 1090 512C1113 476 1161 469 1175 501C1197 561 1104 589 1129 672Z"
    />
    <path
      d="M1176 622C1142 638 1119 682 1150 719Q1163 731 1206 732Q1254 735 1294 729C1327 718 1329 666 1301 618Z"
      fill="url(#rim)"
    />
    <path
      d="M1179 621C1151 649 1136 682 1150 719Q1165 733 1206 733Q1254 735 1294 729C1327 718 1329 666 1301 618Z"
    />
    <path
      d="M1218 670Q1216 664 1221 669Q1239 688 1241 729L1237 728Q1234 704 1218 670ZM1273 670Q1275 664 1277 670Q1279 690 1266 729H1262Q1271 698 1273 670Z"
      fill="#56245f"
    />
    <g fill="#30193c">
      <path d="M1200 734C1201 715 1236 718 1242 732Q1227 738 1200 734" />
      <path d="M1265 731C1269 717 1302 714 1302 731Q1285 737 1265 731" fill="#23132e" />
    </g>
    <path
      d="M1214 735Q1210 721 1218 736ZM1224 736Q1222 721 1230 736ZM1280 734Q1279 721 1285 734ZM1291 733Q1291 720 1296 732Z"
    />
    <path
      fill="url(#rim)"
      d="M1173 623C1165 590 1163 534 1181 523Q1186 518 1214 540Q1228 530 1245 528Q1260 491 1272 494L1298 546L1185 621Z"
    />
    <path
      d="M1176 626C1171 592 1173 527 1184 524Q1187 520 1220 545Q1238 534 1252 533Q1266 491 1273 494Q1281 496 1299 535C1329 561 1336 597 1299 627Q1245 670 1176 626Z"
    />
    <g transform="translate(1256 569) rotate(-22)">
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
          d="M-66 3Q-79-4-93-2M-65 12Q-80 10-94 15M-64 20Q-78 24-89 33M64 1Q82-4 93-3M64 11Q84 11 94 16M63 20Q81 26 87 34"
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
