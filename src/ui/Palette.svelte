<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { createSearch } from '../core/search';
  import type { Catalog, Shortcut } from '../core/types';
  import Icon from './Icon.svelte';

  let {
    catalog,
    page,
    saved,
    open,
    manage,
    add,
  }: {
    catalog: Catalog;
    page?: URL;
    saved: Shortcut[];
    open: (url: string, newTab: boolean) => void;
    manage: () => void;
    add: () => void;
  } = $props();

  const modifier = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl';
  let input: HTMLInputElement;
  let query = $state('');
  const search = $derived(createSearch(catalog, page, saved));
  const matches = $derived(search(query));
  let index = $derived(matches.ambiguous || !matches.results.length ? -1 : 0);
  const selected = $derived(matches.results[index]);

  onMount(() => input.focus());
  function keydown(event: KeyboardEvent) {
    if (event.isComposing || !matches.results.length) return;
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
  {#if matches.ambiguous}Choose a destination
  {:else if query.trim()}{matches.results.length}
    {matches.results.length === 1 ? 'result' : 'results'}
  {:else}Suggestions{/if}
</div>
<div role="listbox" id="results" aria-label="Destinations">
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
          <strong>{result.title}</strong>
          {#if result.service !== 'Link'}<span>{result.service}</span>{/if}
          <span class="meta">{result.private ? 'Private · ' : ''}{result.detail}</span>
        </span>

        <span class="address">{result.url}</span>
      </span>
      {#if index === i}<Icon name="enter" size={16} />{/if}
    </button>
  {/each}
</div>
{#if !matches.results.length}
  <div class="empty">
    {#if matches.missingProject}
      <strong>Which GitHub repository?</strong>
      <p>Open Jump inside a repository or save one by name.</p>
    {:else}
      <strong>No matching pages</strong>
      <p>Try “gmail rules” or “watch later”.</p>
    {/if}
    <button class="primary" onclick={add}>Save a shortcut</button>
  </div>
{/if}
<footer>
  <span><kbd>↑</kbd><kbd>↓</kbd> Select</span>
  <span><kbd><Icon name="enter" size={13} /></kbd> Open</span>
  <span><kbd>{modifier}</kbd><kbd><Icon name="enter" size={13} /></kbd> New tab</span>
</footer>
