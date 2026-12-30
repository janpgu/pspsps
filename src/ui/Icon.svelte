<script module lang="ts">
  import {
    siGithub,
    siGoogle,
    siGmail,
    siYoutube,
    siSpotify,
    siReddit,
    siDiscord,
    siX,
    siNetflix,
    siGalaxus,
    siSonarr,
    siRadarr,
    siJellyfin,
    siPortainer,
    siHomeassistant,
    siProxmox,
    siNginx,
    type SimpleIcon,
  } from 'simple-icons';
  const brands = new Map<string, SimpleIcon>([
    ['GitHub', siGithub],
    ['Google', siGoogle],
    ['Gmail', siGmail],
    ['YouTube', siYoutube],
    ['Spotify', siSpotify],
    ['Reddit', siReddit],
    ['Discord', siDiscord],
    ['X', siX],
    ['Netflix', siNetflix],
    ['Galaxus', siGalaxus],
    ['Sonarr', siSonarr],
    ['Radarr', siRadarr],
    ['Jellyfin', siJellyfin],
    ['Portainer', siPortainer],
    ['Home Assistant', siHomeassistant],
    ['Proxmox VE', siProxmox],
    ['Nginx Proxy Manager', siNginx],
  ]);
</script>

<script lang="ts">
  let { name, size = 18 }: { name: string; size?: number } = $props();
  const brand = $derived(brands.get(name));
</script>

<svg
  aria-hidden="true"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  {#if name === 'search'}
    <circle cx="10.5" cy="10.5" r="7" /><path d="m16 16 5 5" />
  {:else if name === 'explore'}
    <circle cx="12" cy="12" r="9" />
    <path d="m16 8-2.6 5.4L8 16l2.6-5.4Z" />
  {:else if name === 'add'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'saved'}
    <path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z" />
  {:else if name === 'pin'}
    <path d="m14 3 7 7-3 1-4 5-1 4-9-9 4-1 5-4z" fill="var(--pin-fill, none)" />
    <path d="m8.5 15.5-6 6" />
  {:else if name === 'back'}
    <path d="M20 12H4m7-7-7 7 7 7" />
  {:else if name === 'enter'}
    <path d="M20 5v10H4m5-5-5 5 5 5" />
  {:else if name === 'link'}
    <path d="m10 14 4-4m-6 1-3 3a4 4 0 1 0 5 5l3-3m3-3 3-3a4 4 0 1 0-5-5l-3 3" />
  {:else if name === 'server'}
    <rect x="3" y="3" width="18" height="8" rx="2" /><rect
      x="3"
      y="13"
      width="18"
      height="8"
      rx="2"
    /><path d="M7 7h1m-1 10h1" />
  {:else if brand}
    <path
      d={brand.path}
      stroke="none"
      fill={['GitHub', 'X', 'Galaxus'].includes(name) ? 'currentColor' : '#' + brand.hex}
    />
  {:else if name === 'LinkedIn'}
    <rect x="1" y="1" width="22" height="22" rx="3" stroke="none" fill="#0a66c2" />
    <text
      x="12"
      y="19"
      font-size="19"
      font-weight="bold"
      text-anchor="middle"
      fill="white"
      stroke="none"
    >
      in
    </text>
  {:else if name === 'Amazon'}
    <text
      x="12"
      y="15"
      font-size="21"
      font-weight="bold"
      text-anchor="middle"
      fill="currentColor"
      stroke="none"
    >
      a
    </text>
    <path d="M3 17q8 6 18 0m-4-1 4 1-1 4" stroke="#f90" />
  {:else if name === 'delete'}
    <path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7" />
  {:else}
    <text
      x="12"
      y="19"
      font-size="19"
      font-weight="bold"
      text-anchor="middle"
      fill="currentColor"
      stroke="none"
    >
      {name === 'Disney+' ? 'D+' : name[0]}
    </text>
  {/if}
</svg>
