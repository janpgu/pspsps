<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { createSearch } from '../core/search';
  import type { Catalog, Service, Shortcut } from '../core/types';
  import Icon from './Icon.svelte';

  let {
    catalog,
    page,
    saved,
    defaultMarket,
    setup,
    query = $bindable(),
    open,
    manage,
    add,
  }: {
    catalog: Catalog;
    page?: URL;
    saved: Shortcut[];
    defaultMarket: string;
    setup: (service: Service) => void;
    query: string;
    open: (url: string, newTab: boolean) => void;
    manage: () => void;
    add: () => void;
  } = $props();

  const modifier = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl';
  let input: HTMLInputElement;
  let list: HTMLDivElement;
  const search = $derived(createSearch(catalog, page, saved, defaultMarket));
  const matches = $derived(search(query));
  const server = $derived(matches.server);
  let index = $derived(matches.ambiguous || !matches.results.length ? -1 : 0);
  const selected = $derived(matches.results[index]);

  onMount(() => {
    function restoreSearch() {
      if (document.activeElement === document.body) input.focus({ preventScroll: true });
    }
    input.focus({ preventScroll: true });
    // The first focus attempt can precede layout or the browser activating the frame.
    const firstPaint = requestAnimationFrame(restoreSearch);
    window.addEventListener('focus', restoreSearch);
    return () => {
      cancelAnimationFrame(firstPaint);
      window.removeEventListener('focus', restoreSearch);
    };
  });
  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (!matches.results.length) {
      if (event.key === 'Enter' && matches.server) {
        event.preventDefault();
        setup(matches.server);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (selected) open(selected.url, event.ctrlKey || event.metaKey);
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const count = matches.results.length;
      const previous = event.key === 'ArrowUp';
      index =
        index < 0 ? (previous ? count - 1 : 0) : (index + (previous ? -1 : 1) + count) % count;
      void tick().then(() =>
        document.getElementById('result-' + index)?.scrollIntoView({ block: 'nearest' }),
      );
    }
  }
</script>

<header class="search">
  <Icon name="search" size={21} />
  <input
    bind:this={input}
    bind:value={query}
    oninput={() => {
      list.scrollTop = 0;
    }}
    onkeydown={keydown}
    placeholder="Jump to a page…"
    aria-label="Jump to a page"
    role="combobox"
    aria-controls="results"
    aria-expanded="true"
    aria-autocomplete="list"
    aria-activedescendant={selected ? 'result-' + index : undefined}
    autocomplete="off"
    spellcheck="false"
    maxlength="160"
  />
  <button class="icon" onclick={add} aria-label="Save a shortcut" title="Save a shortcut">
    <Icon name="add" size={20} />
  </button>
  <button class="icon" onclick={manage} aria-label="Saved shortcuts" title="Saved shortcuts">
    <Icon name="saved" />
  </button>
</header>

<div class="caption" role="status">
  {#if matches.chooseMarket && matches.results[0]?.service === 'Amazon'}
    <span>Choose an Amazon store</span>
    <button onclick={manage}>Set default</button>
  {:else if matches.ambiguous}Choose a destination
  {:else if query.trim()}{matches.results.length}
    {matches.results.length === 1 ? 'result' : 'results'}
  {:else}Suggestions{/if}
</div>
<div bind:this={list} role="listbox" id="results" aria-label="Destinations">
  {#each matches.results as result, i (result.url)}
    <button
      role="option"
      aria-selected={index === i}
      id={'result-' + i}
      tabindex="-1"
      onclick={(event) => open(result.url, event.ctrlKey || event.metaKey)}
    >
      <span class="service" data-service={result.service}>
        <Icon name={result.service === 'Link' ? 'link' : result.service} size={19} />
      </span>
      <span class="text">
        <span class="title">
          <strong>{result.title}{result.service === 'Amazon' ? ' · ' + result.detail : ''}</strong>
          {#if result.service !== 'Link'}<span>{result.service}</span>{/if}
          <span class="meta">
            {#if result.url.startsWith('http:')}<span class="warning">HTTP · </span>{/if}
            {#if result.private}Private{result.detail ? ' · ' : ''}{/if}
            {#if result.service !== 'Amazon'}{result.detail}{/if}
          </span>
        </span>

        <span class="address">{result.url}</span>
      </span>
      {#if index === i}<Icon name="enter" size={16} />{/if}
    </button>
  {/each}
</div>
{#if !matches.results.length}
  <div class="empty">
    {#if server}
      <strong>Where is {server.name} running?</strong>
      <p>Save its address once to use it from any tab.</p>
      <button class="primary" onclick={() => server && setup(server)}>Set up {server.name}</button>
    {:else if matches.alreadyHere}
      <strong>You’re already on this page.</strong>
    {:else if matches.missingProject}
      <strong>Which GitHub repository?</strong>
      <p>Open Jump inside a repository or save one by name.</p>
    {:else}
      <strong>No matching pages</strong>
      <p>Try “gmail rules” or “watch later”.</p>
    {/if}
    {#if !matches.server && !matches.alreadyHere}<button class="primary" onclick={add}>
        Save a shortcut
      </button>{/if}
  </div>
{/if}
<footer>
  <span><kbd>↑</kbd><kbd>↓</kbd> Select</span>
  <span><kbd><Icon name="enter" size={13} /></kbd> Open</span>
  <span><kbd>{modifier}</kbd><kbd><Icon name="enter" size={13} /></kbd> New tab</span>
</footer>
