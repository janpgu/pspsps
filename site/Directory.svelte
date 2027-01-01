<script lang="ts">
  import { tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { categories, inCategory, popular, shortcuts } from '../src/core/explore';
  import type { Result } from '../src/core/resolve';
  import type { Service } from '../src/core/types';
  import Icon from '../src/ui/Icon.svelte';
  import PrefixTip from '../src/ui/PrefixTip.svelte';
  import { services, total, examples } from './catalog';

  let { ontry }: { ontry: (command: string, result?: Result) => void } = $props();
  const featured = [...popular, 'discord', 'reddit', 'homeassistant'];
  const ordered = [
    ...featured.flatMap((id) => services.filter((s) => s.id === id)),
    ...services.filter((s) => !featured.includes(s.id)),
  ];
  const filters = Object.keys(categories) as (keyof typeof categories)[];
  const narrow = new MediaQuery('(max-width: 800px)');
  let query = $state('');
  let category = $state<keyof typeof categories | ''>('');
  let selected = $state.raw<Service>();
  let page = $state(0);
  let returnPage = 0;
  let back = $state<HTMLButtonElement>();
  let grid: HTMLDivElement;
  let search: HTMLInputElement;

  const matches = $derived(
    ordered
      .filter((s) => !category || inCategory(s, category))
      .map((service) => ({ service, entries: shortcuts(service, query) }))
      .filter(({ entries }) => entries.length),
  );
  const details = $derived(selected && examples(selected));
  const rows = $derived.by(() => {
    if (!details) return matches;
    const entries = matches.find((m) => m.service === selected)?.entries;
    return details.rows.filter((row) => entries?.includes(row.destination));
  });
  const limit = $derived(selected ? 6 : narrow.current ? 8 : 9);
  const start = $derived(Math.min(page, Math.max(0, Math.ceil(rows.length / limit) - 1)) * limit);

  function reset() {
    selected = undefined;
    page = 0;
  }

  async function open(service: Service) {
    returnPage = page;
    selected = service;
    page = 0;
    await tick();
    back?.focus();
  }

  async function close() {
    const id = selected?.id;
    selected = undefined;
    page = returnPage;
    await tick();
    (document.getElementById('service-' + id) ?? grid.querySelector('button'))?.focus();
  }

  async function move(direction: number) {
    page = start / limit + direction;
    await tick();
    grid.querySelector('button')?.focus();
  }
</script>

<section id="shortcuts">
  <h2>Explore shortcuts</h2>
  <p>
    {total} shortcuts across {services.length} services.
    <span class="tip"><PrefixTip {services} {ontry} /></span>
  </p>
  <div class="filters">
    <label>
      <Icon name="search" /><input
        bind:this={search}
        type="search"
        placeholder="Search by service or task…"
        aria-label="Search services or tasks"
        bind:value={query}
        oninput={reset}
      />
    </label>
    <div class="category">
      <select aria-label="Category" bind:value={category} onchange={reset}>
        <option value="">All categories</option>
        {#each filters as name}<option>{name}</option>{/each}
      </select>
    </div>
  </div>
  {#if selected}
    <div class="service-heading">
      <button class="back" bind:this={back} onclick={close}>
        ← All services / {selected.name}
      </button>
      {#if details?.aliases.length}
        <div class="aliases" role="group" aria-label="Service aliases">
          Aliases
          {#each details.aliases as { name, command }}
            <button
              title={'Try ' + command}
              aria-label={'Try ' + command}
              onclick={() => ontry(command)}
            >
              {name}
            </button>
          {/each}
        </div>
      {/if}
    </div>
    {#if details?.hint}
      <p class="hint">
        {details.hint}
        {#if selected.id === 'github'}
          <br />For repository shortcuts, open the repository first or use its saved name, like
          “kronk issues”.
        {/if}
      </p>
    {/if}
  {/if}
  <div class={['grid', { detail: selected }]} bind:this={grid}>
    {#each rows.slice(start, start + limit) as row}
      {#if 'service' in row}
        <button id={'service-' + row.service.id} onclick={() => open(row.service)}>
          <span class="logo"><Icon name={row.service.name} /></span>
          <span>
            {row.service.name}<small>
              {row.entries.length}
              {row.entries.length === 1 ? 'shortcut' : 'shortcuts'}
            </small>
          </span>
        </button>
      {:else}
        <button onclick={() => ontry(row.command, row.result)}>
          <span>{row.destination.name}<small>{row.command}</small></span>
        </button>
      {/if}
    {:else}
      <p class="empty">
        No matching shortcuts. <button
          onclick={() => {
            query = '';
            category = '';
            reset();
            search.focus();
          }}
        >
          Clear filters
        </button>
      </p>
    {/each}
  </div>
  {#if rows.length > limit}
    <div class="pager">
      <button aria-label="Previous page" disabled={!start} onclick={() => move(-1)}>←</button>
      <span aria-live="polite">
        {start + 1}–{Math.min(rows.length, start + limit)} of {rows.length}
        {selected ? 'shortcuts' : 'services'}
      </span>
      <button
        aria-label="Next page"
        disabled={start + limit >= rows.length}
        onclick={() => move(1)}
      >
        →
      </button>
    </div>
  {/if}
  <p class="contribute">
    Missing a shortcut? Save your own or <a
      href="https://github.com/janpgu/pspsps/blob/main/CONTRIBUTING.md#add-a-destination"
    >
      add one for everyone
    </a>
  </p>
</section>

<style>
  section {
    text-align: center;
    padding-top: 5.7cqw;
  }
  p {
    margin: 1cqw 0 2.8cqw;
    color: #e4cee9;
  }
  .tip {
    display: block;
    margin-top: 0.4em;
    font-size: 1rem;
    text-wrap: balance;
  }
  .filters,
  label,
  .pager,
  .grid > button {
    display: flex;
    align-items: center;
  }
  .filters {
    gap: 1.1cqw;
    font-size: 1.0625rem;
    align-items: stretch;
  }
  label,
  select {
    background: #1e132eb0;
    border: 1px solid #9375a4;
    padding: 0.6em 0.9em;
    border-radius: 0.65em;
  }
  label {
    flex: 1;
    gap: 0.6em;
    color: var(--pale);
  }
  label:focus-within {
    outline: 2px solid var(--gold);
  }
  .category {
    position: relative;
  }
  .category::after,
  .grid > button::after {
    content: '';
    width: 0.42em;
    height: 0.42em;
    border: solid #cfb3e8;
    border-width: 0.1em 0.1em 0 0;
  }
  .category::after {
    position: absolute;
    right: 1em;
    top: 50%;
    transform: translateY(-70%) rotate(135deg);
    pointer-events: none;
  }
  select {
    appearance: none;
    width: 100%;
    height: 100%;
    padding-right: 2.8em;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  option {
    background: #281838;
  }
  .service-heading,
  .aliases {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
  }
  .service-heading {
    padding-top: 1em;
    gap: 0.5em 1.25em;
  }
  .back {
    color: var(--gold);
  }
  .aliases {
    gap: 0.5em;
    color: #e4cee9;
    font-size: 1rem;
  }
  .aliases button {
    padding: 0.15em 0.65em;
    border: 1px solid #9375a4;
    border-radius: 0.5em;
    background: #1e132eb0;
  }
  .aliases button:hover {
    border-color: var(--gold);
  }
  .hint {
    text-align: left;
    margin: 0.5em 0 0;
    font-size: 1rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: 2.5cqw;
    margin-top: 1.5cqw;
  }
  .grid > button {
    text-align: left;
    gap: 1.24cqw;
    min-height: max(66px, 8.5cqw);
    padding: 0.6em 0.25em;
    border-bottom: 1px solid #b38dcc30;
    overflow-wrap: anywhere;
  }
  .grid > button::after {
    margin-left: auto;
    transform: rotate(45deg);
    flex: none;
  }
  .grid > button:is(:hover, :focus-visible) {
    background: linear-gradient(90deg, transparent, #f6cbff0d, transparent);
    border-color: #eac8ff73;
  }
  .grid > button:is(:hover, :focus-visible)::after {
    border-color: var(--gold);
  }
  .logo {
    font-size: max(22px, 2.83cqw);
    box-shadow: 0 0 0 1px #ddbbff17;
  }
  small {
    display: block;
    color: #cebbdf;
    font-size: max(12px, 0.82em);
    font-weight: 600;
  }
  .detail {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .detail > button {
    min-height: 6cqw;
  }
  .detail small,
  .empty button {
    color: var(--gold);
  }
  .empty {
    grid-column: 1/-1;
    margin: 4cqw 0;
  }
  .pager {
    justify-content: center;
    gap: 1.3em;
    margin-top: 2.9cqw;
    font-size: 1rem;
    color: #ddc8e8;
  }
  .pager button {
    height: max(36px, 3.6cqw);
    aspect-ratio: 1;
    border: 1px solid #87649d;
    border-radius: 50%;
    font-size: 1.2em;
  }
  .pager button:disabled {
    opacity: 0.42;
  }
  .pager button:enabled:hover {
    border-color: var(--gold);
    color: var(--gold);
  }
  .contribute {
    margin: 2.8cqw auto 0;
    font-size: 1rem;
  }
  @media (max-width: 800px) {
    .filters {
      flex-wrap: wrap;
      gap: 8px;
    }
    label {
      flex-basis: 100%;
    }
    .category {
      width: 100%;
    }
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: 12px;
    }
    .grid > button {
      font-size: 1rem;
      gap: 8px;
      padding: 0.5em 0;
    }
    .grid > button:after {
      display: none;
    }
    .detail {
      grid-template-columns: 1fr;
    }
    section {
      padding-top: 38px;
    }
    p,
    .contribute {
      margin: 14px auto 18px;
    }
    .pager {
      margin-top: 18px;
    }
  }
</style>
