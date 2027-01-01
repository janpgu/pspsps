<script lang="ts">
  import type { Service } from '../core/types';

  let { services, ontry }: { services: Service[]; ontry?: (command: string) => void } = $props();
  const examples = [
    { id: 'gmail', command: 'gm dra', label: 'Gmail Drafts' },
    { id: 'spotify', command: 'spot lib', label: 'Spotify Library' },
  ];
  const visible = $derived(examples.filter(({ id }) => services.some((site) => site.id === id)));
</script>

Type the first few letters of each word.
{#if visible.length}
  Try
  {#each visible as { command, label }, i}
    {#if ontry}
      <button onclick={() => ontry(command)}>{command}</button>
    {:else}
      <strong>{command}</strong>
    {/if}
    for <span>{label}</span>{i === visible.length - 1 ? '.' : ' or '}
  {/each}
{/if}

<style>
  strong,
  span,
  button {
    white-space: nowrap;
  }
  strong {
    color: var(--accent);
  }
  button {
    color: var(--gold);
    text-decoration: underline;
    text-underline-offset: 0.18em;
  }
</style>
