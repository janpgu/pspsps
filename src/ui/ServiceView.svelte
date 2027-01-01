<script lang="ts">
  import { onMount } from 'svelte';
  import { serviceDetails, shortcuts } from '../core/explore';
  import type { Result } from '../core/resolve';
  import type { Service, Shortcut } from '../core/types';
  import Icon from './Icon.svelte';

  let {
    service,
    page,
    saved,
    defaultMarket,
    username,
    profile,
    pins,
    readOnly,
    togglePin,
    setup,
    open,
    back,
    standalone = false,
    initialFilter = '',
  }: {
    service: Service;
    page?: URL;
    saved: Shortcut[];
    defaultMarket: string;
    username: string;
    profile: () => void;
    pins: string[];
    readOnly: boolean;
    togglePin: (key: string) => Promise<void>;
    setup: () => void;
    open: (item: Result, newTab: boolean) => void;
    back: () => void;
    standalone?: boolean;
    initialFilter?: string;
  } = $props();

  function reportLink(destination: string) {
    const url = new URL('https://github.com/janpgu/pspsps/issues/new');
    url.searchParams.set('template', 'broken-link.md');
    url.searchParams.set('title', 'Broken shortcut: ' + service.name + ' · ' + destination);
    return url.href;
  }

  let choice = $state<string>();
  let filter = $derived(initialFilter);
  let list: HTMLDivElement;
  function move(event: KeyboardEvent) {
    if (event.isComposing || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>('.destination:enabled'));
    const index = buttons.findIndex((button) => button === event.target);
    if (index === -1 && event.target !== input) return;
    event.preventDefault();
    const next =
      index < 0 && event.key === 'ArrowUp'
        ? buttons.length - 1
        : index + (event.key === 'ArrowUp' ? -1 : 1);
    (buttons[next] ?? input).focus();
  }
  let input: HTMLInputElement;
  const details = $derived(serviceDetails(service, saved, defaultMarket, page, choice, username));
  const filtered = $derived(shortcuts(service, filter));
  const rows = $derived(
    details.rows
      .filter((row) => filtered.includes(row.destination))
      .map((row) => ({ ...row, pinned: !!row.result && pins.includes(row.result.key) })),
  );
  const server = $derived(service.origin === 'server');
  onMount(() => input.focus({ preventScroll: true }));
</script>

<svelte:window onkeydown={move} />
<section class="details" aria-label={service.name + ' shortcuts'}>
  <header>
    <button class="icon" aria-label="Back" onclick={back}><Icon name="back" /></button>
    <span class="service" data-service={service.name}><Icon name={service.name} size={20} /></span>
    <h1>{service.name}</h1>
    <span>
      {service.destinations.length}
      {service.destinations.length === 1 ? 'shortcut' : 'shortcuts'}
    </span>
  </header>
  {#if details.aliases.length}
    <div class="aliases" role="group" aria-label="Service aliases">
      Aliases
      {#each details.aliases as { name }}
        <span class="phrase">{name}</span>
      {/each}
    </div>
  {/if}
  <div class="tools">
    <label>
      <Icon name="search" size={16} />
      <input
        type="search"
        bind:this={input}
        bind:value={filter}
        placeholder="Filter shortcuts"
        aria-label="Filter shortcuts"
        autocomplete="off"
        spellcheck="false"
        onkeydown={(e) => {
          if (e.isComposing) return;
          if (e.key === 'Enter' && rows.length === 1 && rows[0]?.result) {
            e.preventDefault();
            open(rows[0].result, e.ctrlKey || e.metaKey);
          }
          if (e.key === 'Escape' && filter) {
            e.preventDefault();
            e.stopPropagation();
            filter = '';
          }
        }}
      />
    </label>
    {#if details.options.length}
      <select
        aria-label={details.label}
        value={details.selected}
        onchange={(event) => (choice = event.currentTarget.value)}
      >
        <option value="" disabled>Choose {details.label.toLowerCase()}</option>
        {#each details.options as option (option.value)}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
    {/if}
  </div>
  {#if details.hint}<p class="hint">{details.hint}</p>{/if}
  {#if details.setup && !readOnly}
    <div class="setup">
      <span>
        {server
          ? 'Save your ' + service.name + ' address to open these pages.'
          : 'Save a repository to use its shortcuts from any tab.'}
      </span>
      <button class="primary" onclick={setup}>
        {server ? 'Set up ' + service.name : 'Add repository'}
      </button>
    </div>
  {/if}
  <div class="destinations" bind:this={list}>
    {#each rows as { destination, result, command, pinned } (destination.id)}
      <div class="row">
        <button
          class="destination"
          disabled={!result}
          onclick={(event) => result && open(result, event.ctrlKey || event.metaKey)}
        >
          <span class="text">
            <span class="title">
              <strong>{destination.name}</strong>
              {#if result?.url.startsWith('http:')}<span class="warning">HTTP</span>{/if}
              {#if result?.private}Private{/if}
              {result?.detail ?? destination.hint ?? ''}
            </span>
            {#if result}<small>{result.url}</small>{/if}
          </span>
          <span class="phrase">{command}</span>
          {#if result}<Icon name="enter" size={14} />{/if}
        </button>
        {#if !readOnly && !result && destination.context === 'profile'}
          <button class="primary" onclick={profile}>Set up profile</button>
        {:else if result && !readOnly}
          <button
            class={{ icon: true, pinned }}
            aria-label={(pinned ? 'Unpin ' : 'Pin ') + destination.name}
            title={pinned ? 'Unpin' : 'Pin'}
            onclick={() => togglePin(result.key)}
          >
            <Icon name="pin" size={17} />
          </button>
        {/if}
        <a
          class="icon report"
          href={reportLink(destination.name)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={'Report broken shortcut on GitHub: ' + destination.name}
          title="Report broken shortcut on GitHub (opens a new tab)"
        >
          <Icon name="flag" size={16} />
        </a>
      </div>
    {:else}
      <p class="empty" role="status">No matching shortcuts for {service.name}.</p>
    {/each}
  </div>
  <footer>
    <span>{standalone ? 'Opens in a new tab' : 'Esc to go back'}</span><span>
      Type the shortcut in the search box
    </span>
  </footer>
</section>

<style>
  .details {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .hint {
    margin: 0 16px 10px;
    overflow-wrap: anywhere;
  }
  header,
  .aliases,
  .hint,
  .setup {
    font-size: 13px;
    color: var(--muted);
  }
  h1 {
    color: var(--ink);
  }
  .aliases {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 10px 16px 0;
  }
  .aliases .phrase {
    max-width: 100%;
  }
  .tools,
  .setup,
  label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .tools,
  .setup {
    padding: 12px 16px;
  }
  .setup {
    background: var(--hover);
    justify-content: space-between;
  }
  .setup button {
    flex: none;
  }
  label {
    flex: 1;
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 8px 10px;
    color: var(--muted);
  }
  label:focus-within {
    border-color: var(--accent);
  }
  label input {
    flex: 1;
    outline-offset: 3px;
    color: var(--ink);
  }
  select {
    width: 48%;
  }
  .destinations {
    min-height: 80px;
    overflow-y: auto;
    padding: 0 8px;
    max-height: 420px;
  }
  .row {
    border-radius: 9px;
    padding-right: 6px;
  }
  .row:has(.destination:enabled):hover {
    background: var(--hover);
  }
  .destination {
    padding: 11px;
    gap: 12px;
    flex: 1;
    color: var(--muted);
  }
  .destination:disabled {
    cursor: default;
  }
  .phrase {
    font-size: 12px;
    color: var(--accent);
    background: var(--hover);
    border: 1px solid var(--line);
    border-radius: 6px;
    max-width: 38%;
    overflow-wrap: anywhere;
    padding: 3px 7px;
  }
  .report {
    display: grid;
    place-items: center;
    border-radius: 7px;
  }
  .report:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .report:hover {
    color: var(--accent);
    background: var(--surface);
  }
  .pinned {
    color: var(--highlight);
    --pin-fill: currentColor;
  }
  :global(.directory) .destinations {
    max-height: none;
  }
  :global(.directory) .destination {
    padding: 15px 12px;
  }
  :global(.directory) strong {
    font-size: 16px;
  }
  :global(.directory) .phrase {
    font-size: 14px;
  }
  @media (max-width: 450px) {
    .tools,
    .setup {
      flex-wrap: wrap;
    }
    label,
    select {
      min-width: 100%;
    }
    .destination {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      justify-items: start;
      justify-content: stretch;
      gap: 4px;
    }
    .phrase {
      max-width: 100%;
    }
    .destination :global(svg) {
      display: none;
    }
  }
</style>
