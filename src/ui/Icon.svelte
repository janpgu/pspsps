<script lang="ts">
  let { name, size = 18 }: { name: string; size?: number } = $props();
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
  {:else if name === 'add'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'saved'}
    <path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z" />
  {:else if name === 'back'}
    <path d="M20 12H4m7-7-7 7 7 7" />
  {:else if name === 'enter'}
    <path d="M20 5v10H4m5-5-5 5 5 5" />
  {:else if name === 'link'}
    <path d="m10 14 4-4m-6 1-3 3a4 4 0 1 0 5 5l3-3m3-3 3-3a4 4 0 1 0-5-5l-3 3" />
  {:else if name === 'GitHub'}
    <circle cx="6" cy="5" r="2.5" /><circle cx="6" cy="19" r="2.5" /><circle
      cx="18"
      cy="5"
      r="2.5"
    />
    <path d="M6 7.5v9M18 7.5c0 7.5-12 3.5-12 9" />
  {:else if name === 'Gmail'}
    <path d="M3 19V6l9 7 9-7v13" stroke-width="3.5" stroke-linejoin="round" />
  {:else if name === 'YouTube'}
    <rect x="1" y="5" width="22" height="14" rx="4" fill="currentColor" stroke="none" />
    <path d="M10 8.5v7l6-3.5z" fill="#fff" stroke="none" />
  {:else if name === 'Spotify'}
    <circle cx="12" cy="12" r="11" fill="currentColor" stroke="none" />
    <path d="M5 9q7-2.5 14 1M6 12.5q6-2 12 1M7 16q5-1.6 10 .8" stroke="var(--surface)" />
  {:else if name === 'delete'}
    <path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7" />
  {/if}
</svg>
