<script module lang="ts">
  import {
    siGithub,
    siGoogle,
    siGooglechrome,
    siClaude,
    siJira,
    siFigma,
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
    siGoogledrive,
    siGooglecalendar,
    siGooglephotos,
    siDropbox,
    siNotion,
    siTrello,
    siTodoist,
    siToggl,
    siTwitch,
    siAppletv,
    siCrunchyroll,
    siPlex,
    siInstagram,
    siFacebook,
    siTiktok,
    siBluesky,
    siPinterest,
    siGitlab,
    siDocker,
    siCloudflare,
    siVercel,
    siNpm,
    siTailscale,
    siDigitalocean,
    siHetzner,
    siOvh,
    siAkamai,
    siVultr,
    siGooglecloud,
    siQbittorrent,
    siSynology,
    siImmich,
    siUptimekuma,
    siGrafana,
    siSteam,
    siEpicgames,
    siGogdotcom,
    siPaypal,
    siEbay,
    siAliexpress,
    type SimpleIcon,
  } from 'simple-icons';
  const brands = new Map<string, SimpleIcon>([
    ['GitHub', siGithub],
    ['Google Drive', siGoogledrive],
    ['Google Calendar', siGooglecalendar],
    ['Google Photos', siGooglephotos],
    ['Dropbox', siDropbox],
    ['Notion', siNotion],
    ['Trello', siTrello],
    ['Todoist', siTodoist],
    ['Toggl Track', siToggl],
    ['Twitch', siTwitch],
    ['Apple TV+', siAppletv],
    ['Crunchyroll', siCrunchyroll],
    ['Plex', siPlex],
    ['Instagram', siInstagram],
    ['Facebook', siFacebook],
    ['TikTok', siTiktok],
    ['Bluesky', siBluesky],
    ['Pinterest', siPinterest],
    ['GitLab', siGitlab],
    ['Docker Hub', siDocker],
    ['Cloudflare', siCloudflare],
    ['Vercel', siVercel],
    ['npm', siNpm],
    ['Tailscale', siTailscale],
    ['DigitalOcean', siDigitalocean],
    ['Hetzner', siHetzner],
    ['OVHcloud', siOvh],
    ['Linode', siAkamai],
    ['Vultr', siVultr],
    ['Google Cloud', siGooglecloud],
    ['qBittorrent', siQbittorrent],
    ['Synology DSM', siSynology],
    ['Immich', siImmich],
    ['Uptime Kuma', siUptimekuma],
    ['Grafana', siGrafana],
    ['Steam', siSteam],
    ['Epic Games', siEpicgames],
    ['GOG', siGogdotcom],
    ['PayPal', siPaypal],
    ['eBay', siEbay],
    ['AliExpress', siAliexpress],
    ['Google', siGoogle],
    ['Chrome', siGooglechrome],
    ['Claude', siClaude],
    ['Jira', siJira],
    ['Figma', siFigma],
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
  {:else if name === 'flag'}
    <path d="M5 21V4C10 0 14 8 20 4v10c-6 4-10-4-15 0" />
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
      fill={[
        'GitHub',
        'X',
        'Galaxus',
        'Notion',
        'Apple TV+',
        'Vercel',
        'Steam',
        'Epic Games',
        'GOG',
        'Synology DSM',
        'TikTok',
      ].includes(name)
        ? 'currentColor'
        : '#' + brand.hex}
    />
  {:else if name === 'Slack'}
    {#each ['#36c5f0', '#2eb67d', '#ecb22e', '#e01e5a'] as color, i}
      <g transform={'rotate(' + i * 90 + ' 12 12)'} fill={color} stroke="none">
        <rect x="1" y="6.8" width="10.3" height="4.5" rx="2.25" />
        <path d="M11.3 5.6H9a2.3 2.3 0 1 1 2.3-2.3Z" />
      </g>
    {/each}
  {:else if name === 'Teams'}
    <circle cx="18" cy="6" r="3" fill="#9699f8" stroke="none" />
    <rect x="14" y="10" width="9" height="9" rx="3" fill="#777be7" stroke="none" />
    <circle cx="11" cy="5" r="4" fill="#888cf3" stroke="none" />
    <path d="M5 10h13v6a6.5 6.5 0 0 1-13 0Z" fill="#6264c5" stroke="none" />
    <rect x="1" y="8" width="13" height="13" rx="2" fill="#4648a1" stroke="none" />
    <path d="M5 12h5m-2.5 0v5" stroke="white" />
  {:else if name === 'ChatGPT'}
    <path d="M5 18a9 9 0 1 1 4 2.5L4 22Z" /><path d="M8 10h8m-8 4h5" />
  {:else if name === 'Outlook'}
    <rect x="7" y="3" width="15" height="18" rx="2" fill="#087cd5" stroke="none" />
    <path d="M8 9l7 5 7-5v11H8Z" fill="#40b8ff" stroke="none" />
    <rect x="1" y="6" width="13" height="13" rx="1.5" fill="#135ab6" stroke="none" />
    <ellipse cx="7.5" cy="12.5" rx="3" ry="3.6" stroke="white" />
  {:else if name === 'Prime Video'}
    <path d="m9 2 10 6-10 6z" fill="#0095ed" stroke="none" />
    <path d="M2 16q9 7 19 0m-4-1 5-.5-2 5" stroke="#0095ed" />
  {:else if name === 'Microsoft Azure'}
    <path
      fill="#008ad7"
      stroke="none"
      d="M8 2h8l7 20h-8l-1-4H9l-1 4H1zm4 6-2 7h4z"
      fill-rule="evenodd"
    />
    <path d="m8 13 10 9h5l-3-9" stroke="none" fill="#0062af" />
  {:else if name === 'Amazon Web Services'}
    <text x="12" y="14" font-size="12" text-anchor="middle" fill="currentColor" stroke="none">
      aws
    </text>
    <path d="M3 17q8 6 18 0m-4-1 4 1-1 4" stroke="#f90" />
  {:else if name === 'Lidarr'}
    <g stroke="#16b995">
      <path d="M1 12h3m12 0h7M5 8v8m4-13v18m4-15v12m4-9v6" />
    </g>
  {:else if name === 'Bazarr'}
    <rect x="2" y="4" width="20" height="16" rx="3" stroke="#509be5" />
    <path d="M6 12h4m3 0h5M6 16h7m3 0h2" stroke="#509be5" />
  {:else if name === 'Aruba'}
    <circle cx="12" cy="12" r="10" stroke="none" fill="#e84f17" />
    <path d="M8 18 12 6l4 12m-7-4h6" stroke="white" />
  {:else if name === 'netcup'}
    <path d="M4 20V4m0 7c0-9 15-10 15 0v9" stroke-width="4" stroke="#74a631" />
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
