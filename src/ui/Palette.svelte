<script lang="ts">
  import { onMount, tick } from 'svelte';

  import { createSearch } from '../core/search';
  import type { Result } from '../core/resolve';
  import type { Preferences } from '../core/suggestions';
  import { shortcutCount, type Catalog, type Service, type Shortcut } from '../core/types';
  import Midnight from './Midnight.svelte';
  import Icon from './Icon.svelte';

  let {
    catalog,
    page,
    saved,
    defaultMarket,
    username,
    profile,
    prefs,
    readOnly,
    togglePin,
    setup,
    query = $bindable(),
    open,
    welcome,
    blink,
    browse,
    explore,
    manage,
    add,
  }: {
    catalog: Catalog;
    page?: URL;
    saved: Shortcut[];
    defaultMarket: string;
    username: string;
    profile: () => void;
    prefs: Preferences;
    readOnly: boolean;
    togglePin: (key: string) => Promise<void>;
    setup: (service: Service) => void;
    query: string;
    open: (result: Result, newTab: boolean) => void;
    welcome: boolean;
    blink: boolean;
    browse: (service: Service) => void;
    explore: () => void;
    manage: () => void;
    add: () => void;
  } = $props();

  const modifier = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl';
  let input: HTMLInputElement;
  let list: HTMLDivElement;
  let scrolled = false;
  const search = $derived(createSearch(catalog, page, saved, defaultMarket, prefs, username));
  let tried = $state(false);
  const intro = $derived(welcome && !tried && !query.trim());
  const matches = $derived.by(() => {
    const found = search(query);
    if (intro) return { ...found, results: found.results.slice(0, 3) };
    return found;
  });
  const server = $derived(matches.server);
  let index = $derived(matches.ambiguous || !matches.results.length ? -1 : 0);
  // Mount the first screen immediately. Grow the list on demand in either direction
  // so wrapping to the last match doesn't mount thousands of intervening rows.
  const batch = 9;
  let range = $derived({ start: 0, end: Math.min(batch, matches.results.length) });
  const { start, end } = $derived(range);
  const visible = $derived(
    matches.results.slice(start, end).map((result, offset) => ({ result, i: start + offset })),
  );
  async function reveal(next: number) {
    if (next < start || next >= end) {
      range = { start: Math.max(0, next - batch + 1), end: next + batch };
    }
    index = next;
    await tick();
    document.getElementById('result-' + next)?.scrollIntoView({ block: 'nearest' });
  }
  async function scrollResults() {
    scrolled = list.scrollTop > 0;
    if (
      list.scrollTop + list.clientHeight >= list.scrollHeight - 80 &&
      end < matches.results.length
    )
      range = { start, end: end + batch };
    if (start && list.scrollTop < 80) {
      const height = list.scrollHeight;
      range = { start: Math.max(0, start - batch), end };
      await tick();
      if (list?.isConnected) list.scrollTop += list.scrollHeight - height;
    }
  }
  const selected = $derived(matches.results[index]);
  const pinned = $derived(new Set(prefs.pins));
  const action = $derived(selected && pinned.has(selected.key) ? 'Unpin' : 'Pin');
  const pinShortcut = navigator.platform.startsWith('Mac') ? '⌥P' : 'Alt+P';
  const total = $derived(shortcutCount(catalog.services));
  const context = $derived(matches.context);
  const examples = $derived(
    Object.entries({
      youtube: 'yt subscriptions',
      spotify: 'spotify cancel',
      amazon: 'amazon orders',
    })
      .filter(([id]) => !prefs.services?.some((entry) => entry.hidden && entry.id === id))
      .map(([, example]) => example),
  );
  const sleeping = $derived(
    !matches.results.length &&
      !server &&
      !matches.alreadyHere &&
      !matches.missingProject &&
      !matches.missingProfile,
  );
  function group(result?: Result) {
    if (result && pinned.has(result.key)) return 'Pinned';
    if (context && result?.service === context.name) return 'On ' + context.name;
    return 'Suggestions';
  }
  let announcement = $state('');

  async function pin(result: Result) {
    const originalQuery = query;
    const wasPinned = pinned.has(result.key);
    await togglePin(result.key);
    await tick();
    if (wasPinned === pinned.has(result.key) || originalQuery !== query || !input?.isConnected)
      return;
    announcement = (wasPinned ? 'Unpinned ' : 'Pinned ') + result.service + ' ' + result.title;
    const next = matches.results.findIndex((row) => row.key === result.key);
    if (next >= 0) await reveal(next);
    input.focus({ preventScroll: true });
  }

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
    if (event.isComposing || (event.repeat && event.key === 'Enter')) return;
    if (!matches.results.length) {
      if (readOnly) return;
      if (event.key === 'Enter' && matches.missingProfile) {
        event.preventDefault();
        profile();
      } else if (event.key === 'Enter' && matches.server) {
        event.preventDefault();
        setup(matches.server);
      }
      return;
    }
    if (event.altKey && event.code === 'KeyP' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (!readOnly && selected && !event.repeat) void pin(selected);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (selected) open(selected, event.ctrlKey || event.metaKey);
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const count = matches.results.length;
      const previous = event.key === 'ArrowUp';
      void reveal(
        index < 0 ? (previous ? count - 1 : 0) : (index + (previous ? -1 : 1) + count) % count,
      );
    }
  }
</script>

<Midnight full={welcome} index={intro ? -1 : index} {sleeping} {blink} />
<header class="search">
  <Icon name="search" size={21} />
  <input
    bind:this={input}
    bind:value={query}
    oninput={() => {
      tried = true;
      if (scrolled) list.scrollTop = 0;
    }}
    onkeydown={keydown}
    placeholder="Jump to a page…"
    aria-label="Jump to a page"
    aria-describedby="search-help"
    role="combobox"
    aria-controls="results"
    aria-expanded={matches.results.length > 0}
    aria-autocomplete="list"
    aria-activedescendant={selected ? 'result-' + index : undefined}
    autocomplete="off"
    spellcheck="false"
    maxlength="160"
  />
  {#if !readOnly}
    <button class="icon" onclick={add} aria-label="Save a shortcut" title="Teach pspsps">
      <Icon name="add" size={20} />
    </button>
    <button class="icon" onclick={manage} aria-label="Saved shortcuts" title="Saved shortcuts">
      <Icon name="saved" />
    </button>
  {/if}
  <button class="icon" onclick={explore} aria-label="Explore shortcuts" title="Explore shortcuts">
    <Icon name="explore" size={20} />
  </button>
</header>
{#if intro && examples.length}
  <section class="examples" aria-label="Try a shortcut">
    <div>
      <strong>Try a shortcut</strong><button onclick={explore}>Explore all {total} →</button>
    </div>
    <div>
      {#each examples as example}
        <button
          onclick={() => {
            tried = true;
            query = example;
            input.focus();
            void tick().then(() => input.setSelectionRange(query.length, query.length));
          }}
        >
          {example}
        </button>
      {/each}
    </div>
  </section>
{/if}

<span class="sr-only" id="search-help">
  Use the arrow keys to select a page and Enter to open it.{#if !readOnly}
    Press {pinShortcut} to toggle its pin.{/if}
</span>
<div class="caption" role="status">
  {#if matches.chooseMarket && matches.results[0]?.service === 'Amazon'}
    <span>Choose an Amazon store</span>
    <span class="sr-only">
      Use the arrow keys to select one of {matches.results.length} results.
    </span>
    {#if !readOnly}<button onclick={manage}>Set default</button>{/if}
  {:else if matches.ambiguous && !selected}Choose a destination<span class="sr-only">
      Use the arrow keys to select one of {matches.results.length} results.
    </span>
  {:else if query.trim()}{matches.results.length}
    {matches.results.length === 1 ? 'result' : 'results'}
  {:else}
    <span>{group(matches.results[0])}</span>
    {#if context}
      <button onclick={() => context && browse(context)}>
        See all {context.destinations.length}{group(matches.results[0]) === 'On ' + context.name
          ? ''
          : ' on ' + context.name} →
      </button>
    {/if}
  {/if}
</div>
<span class="sr-only" role="status">{announcement}</span>
<div
  bind:this={list}
  onscroll={scrollResults}
  role="listbox"
  id="results"
  aria-label="Destinations"
>
  {#each visible as { result, i }}
    {#if !query.trim() && i && group(result) !== group(matches.results[i - 1])}
      <div class="caption" role="presentation">{group(result)}</div>
    {/if}
    <button
      role="option"
      aria-posinset={i + 1}
      aria-setsize={matches.results.length}
      aria-selected={index === i}
      id={'result-' + i}
      tabindex="-1"
      onclick={(event) => {
        if (event.target instanceof Element && event.target.closest('.pin')) void pin(result);
        else open(result, event.ctrlKey || event.metaKey);
      }}
    >
      <span class="service" data-service={result.service}>
        <Icon name={result.service === 'Link' ? 'link' : result.service} size={19} />
      </span>
      <span class="text">
        <span class="title">
          <strong>
            {result.title}{result.service === 'Amazon' ? ' · ' + result.detail : ''}
          </strong>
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
      {#if pinned.has(result.key)}<span class="sr-only">Pinned</span>{/if}
      {#if !readOnly}
        <span
          class={{ pin: true, pinned: pinned.has(result.key) }}
          aria-hidden="true"
          title={(pinned.has(result.key) ? 'Unpin' : 'Pin') + ' (' + pinShortcut + ')'}
        >
          <Icon name="pin" size={16} />
        </span>
      {/if}
    </button>
  {/each}
</div>
{#if !matches.results.length}
  <div class="empty" role="status">
    {#if readOnly && (matches.missingProfile || server || matches.missingProject)}
      <strong>This shortcut needs your saved settings.</strong>
    {:else if matches.missingProfile}
      <strong>What’s your GitHub username?</strong>
      <p>Enter your username to use “gh profile”.</p>
      <button class="primary" onclick={profile}>Set up GitHub profile</button>
    {:else if server}
      <strong>
        {server.id === 'jira'
          ? 'Which Jira site do you use?'
          : 'Where is ' + server.name + ' running?'}
      </strong>
      <p>Enter the address you use to open {server.name}.</p>
      <button class="primary" onclick={() => server && setup(server)}>Set up {server.name}</button>
    {:else if matches.alreadyHere}
      <strong>You’re already on this page.</strong>
    {:else if matches.missingProject}
      <strong>Which GitHub repository?</strong>
      <p>Open pspsps inside a repository or save one by name.</p>
    {:else}
      <strong>No matching pages</strong>
      <p>Try “gmail rules” or “watch later”.</p>
    {/if}
    {#if !readOnly && !matches.server && !matches.alreadyHere && !matches.missingProfile}<button
        class="primary"
        onclick={add}
      >
        Save a shortcut
      </button>{/if}
  </div>
{/if}
<footer>
  {#if matches.results.length}
    <span><kbd>↑</kbd><kbd>↓</kbd> Select</span>
  {:else if !readOnly && (matches.missingProfile || server)}
    <span><kbd><Icon name="enter" size={13} /></kbd> Set up</span>
  {/if}
  {#if selected && !readOnly}
    <button
      aria-label={pinShortcut +
        ' ' +
        action +
        ' ' +
        selected.service +
        ' ' +
        selected.title +
        (selected.detail ? ' · ' + selected.detail : '')}
      aria-keyshortcuts="Alt+P"
      onclick={() => selected && pin(selected)}
    >
      <kbd>{pinShortcut}</kbd>
      {action}
    </button>
  {/if}
  {#if selected}
    <span><kbd><Icon name="enter" size={13} /></kbd> Open</span>
    <span><kbd>{modifier}</kbd><kbd><Icon name="enter" size={13} /></kbd> New tab</span>
  {:else}
    <span><kbd>Esc</kbd> Close</span>
  {/if}
</footer>

<style>
  #results .caption {
    padding-inline: 10px;
  }
  .examples {
    padding: 10px 18px 14px;
    border-bottom: 1px solid var(--line);
  }
  .examples div {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .examples div:first-child {
    justify-content: space-between;
    margin-bottom: 6px;
  }
  .examples button {
    font-size: 13px;
    color: var(--accent);
    padding: 4px 0;
  }
  .examples div:last-child button {
    background: var(--hover);
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .examples div:last-child button:hover {
    background: var(--selected);
  }
  @media (max-height: 480px) {
    .examples {
      padding-block: 2px 6px;
    }
    .examples div:first-child {
      margin-bottom: 2px;
    }
  }
</style>
