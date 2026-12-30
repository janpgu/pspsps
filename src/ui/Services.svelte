<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { normalize } from '../core/matching';
  import type { ServicePreference } from '../core/personalization';
  import type { Service } from '../core/types';
  import Icon from './Icon.svelte';

  let {
    services,
    preferences = [],
    busy,
    error,
    save,
    clearError,
  }: {
    services: Service[];
    preferences?: ServicePreference[];
    busy: boolean;
    error: string;
    save: (entry: ServicePreference) => Promise<void>;
    clearError: () => void;
  } = $props();

  let filter = $state('');
  let editing = $state('');
  let alias = $state('');
  let input: HTMLInputElement;
  let editor = $state<HTMLInputElement>();
  const entries = $derived(
    services
      .map((site) => ({
        site,
        pref: preferences.find((entry) => entry.id === site.id) ?? {
          id: site.id,
          alias: '',
          hidden: false,
        },
      }))
      .sort((a, b) => a.site.name.localeCompare(b.site.name)),
  );
  const term = $derived(normalize(filter));
  const matches = $derived(
    entries.filter(({ site, pref }) =>
      normalize([site.name, ...site.aliases, pref.alias].join(' ')).includes(term),
    ),
  );
  onMount(() => input.focus());

  async function edit(pref?: ServicePreference) {
    const previous = editing;
    clearError();
    editing = pref?.id ?? '';
    alias = pref?.alias ?? '';
    await tick();
    if (pref) editor?.select();
    else (document.getElementById('alias-' + previous) ?? input).focus();
  }

  async function commit(entry: ServicePreference) {
    await save(entry);
    await tick();
    if (!error) await edit();
  }
</script>

<header class="search">
  <Icon name="search" />
  <input
    type="search"
    aria-label="Find a service"
    placeholder="Find a service…"
    autocomplete="off"
    spellcheck="false"
    bind:this={input}
    bind:value={filter}
    oninput={() => {
      editing = '';
      clearError();
    }}
  />
</header>
<section class="saved" aria-label="Service preferences">
  {#each matches as { site, pref } (site.id)}
    <div class="row">
      <button class="edit" id={'alias-' + site.id} disabled={busy} onclick={() => edit(pref)}>
        <span class="service" data-service={site.name}><Icon name={site.name} /></span>
        <span class="text">
          <strong>{site.name}</strong>
          <small>{pref.alias || 'Add alias'}</small>
        </span>
      </button>
      <button
        class="visibility"
        aria-label={(pref.hidden ? 'Show ' : 'Hide ') + site.name}
        disabled={busy}
        onclick={() => save({ ...pref, hidden: !pref.hidden })}
      >
        {pref.hidden ? 'Show' : 'Hide'}
      </button>
    </div>
    {#if editing === site.id}
      <form
        onsubmit={(event) => {
          event.preventDefault();
          void commit({ ...pref, alias });
        }}
      >
        <label>
          Alias for {site.name}
          <input
            bind:this={editor}
            bind:value={alias}
            maxlength="32"
            autocomplete="off"
            spellcheck="false"
            onkeydown={(e) => {
              if (e.key === 'Escape' && !e.isComposing) {
                e.preventDefault();
                e.stopPropagation();
                void edit();
              }
            }}
          />
        </label>
        <p>Use this name on its own or before a shortcut. Clear it to remove the alias.</p>
        <div class="actions">
          <button type="button" onclick={() => edit()}>Cancel</button>
          <button class="primary" disabled={busy}>Save alias</button>
        </div>
      </form>
    {/if}
  {:else}
    <p class="empty" role="status">No services match your search.</p>
  {/each}
</section>
<footer>Hidden services stay here. Your pins and server settings are kept.</footer>

<style>
  .visibility {
    color: var(--accent);
    font-size: 13px;
    font-weight: 700;
    margin-right: 6px;
  }
  form {
    background: var(--hover);
    border-radius: 12px;
    margin: 0 6px 6px;
    gap: 9px;
  }
  form input {
    background: var(--surface);
  }
  .row + .row {
    border-top: 1px solid var(--line);
  }
</style>
