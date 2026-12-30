<script lang="ts">
  import { tick, onMount } from 'svelte';
  import { dismiss, loadPopup, navigate, openShortcuts } from '../browser';
  import { readSettings, updateSettings, type Change } from '../storage';
  import { marketplaces } from '../core/amazon';
  import type { Service, Shortcut } from '../core/types';
  import { repository } from '../core/urls';
  import Palette from './Palette.svelte';
  import Editor from './Editor.svelte';
  import Icon from './Icon.svelte';

  let { data }: { data: Awaited<ReturnType<typeof loadPopup>> } = $props();
  let settings = $derived(data.settings);
  let { saved, defaultMarket, prefs, unavailable } = $derived(settings);
  const apps = $derived(data.catalog.services.filter((service) => service.origin === 'server'));
  let setup = $state.raw<Service>();
  let query = $state('');
  let mode = $state<'search' | 'manage' | 'edit'>('search');
  let from = $state<'search' | 'manage'>('search');
  let draft = $state.raw<Shortcut>();
  let deleting = $state('');
  let error = $state('');
  let busy = $state(false);
  let learning: HTMLInputElement | undefined = $state();
  let market: HTMLSelectElement | undefined = $state();
  let backButton = $state<HTMLButtonElement>();
  const project = $derived(data.page && repository(data.page));

  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await action();
    } catch (cause) {
      if (market) market.value = defaultMarket;
      if (learning) learning.checked = prefs.usage !== null;
      error = cause instanceof Error ? cause.message : 'The operation failed. Try again.';
    } finally {
      busy = false;
    }
  }

  async function refresh() {
    settings = readSettings(await chrome.storage.local.get(null), data.incognito);
  }

  onMount(() => {
    function changed(changes: Record<string, chrome.storage.StorageChange>) {
      if (
        !busy &&
        Object.keys(changes).some((key) => key !== 'storageVersion' && key !== 'welcomed')
      ) {
        void refresh().catch(() => {
          error = 'Reopen pspsps to refresh your shortcuts.';
        });
      }
    }
    chrome.storage.local.onChanged.addListener(changed);
    return () => chrome.storage.local.onChanged.removeListener(changed);
  });

  async function change(action: Change) {
    await updateSettings(action);
    await refresh();
  }

  function show(next: 'manage' | 'search') {
    deleting = '';
    error = '';
    mode = next;
    if (next === 'manage') void tick().then(() => backButton?.focus());
  }
  function edit(item?: Shortcut, server?: Service) {
    deleting = '';
    setup = server;
    from = mode === 'manage' ? 'manage' : 'search';
    draft = item;
    error = '';
    mode = 'edit';
  }
  function back() {
    if (deleting) cancelDelete();
    else if (mode === 'search') dismiss();
    else show(mode === 'edit' ? from : 'search');
  }
  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      back();
    }
  }
  async function resetUsage() {
    await run(() => change({ kind: 'reset' }));
    await tick();
    learning?.focus();
  }
  function save(item: Shortcut) {
    void run(async () => {
      await change({ kind: 'save', item });
      show(setup && item.kind === 'server' ? 'search' : 'manage');
    });
  }
  function togglePin(key: string) {
    const pinned = !prefs.pins.includes(key);
    return run(() => change({ kind: 'pin', key, pinned }));
  }
  function cancelDelete() {
    const id = deleting;
    deleting = '';
    void tick().then(() => document.getElementById('delete-' + id)?.focus());
  }
  function remove(id: string) {
    if (deleting !== id) {
      deleting = id;
      void tick().then(() => document.getElementById('cancel-delete')?.focus());
      return;
    }
    void run(async () => {
      await change({ kind: 'remove', id });
      show('manage');
    });
  }
</script>

<svelte:window onkeydown={keydown} />
{#if mode === 'manage' || (mode === 'search' && data.welcome)}
  <img
    class="banner"
    src="/pspsps.webp"
    width="1456"
    height="464"
    alt="pspsps — Summon your shortcuts."
  />
{:else if mode === 'search'}
  <img class="banner" src="/night.webp" width="1456" height="152" alt="" />
{/if}
{#if mode === 'search'}
  {#if !data.binding}
    <button class="notice" onclick={() => run(openShortcuts)}>
      Assign a shortcut to open pspsps in the center of the page →
    </button>
  {/if}
  <Palette
    catalog={data.catalog}
    page={data.page}
    {saved}
    {defaultMarket}
    {prefs}
    {togglePin}
    bind:query
    setup={(server) => edit(undefined, server)}
    open={(result, newTab) =>
      run(() => navigate(data.tabId, result, newTab, saved, prefs.usage !== null))}
    manage={() => show('manage')}
    add={() => edit()}
  />
{:else}
  <header>
    <button class="icon" bind:this={backButton} aria-label="Back" onclick={back}>
      <Icon name="back" />
    </button>
    <h1>{mode === 'manage' ? 'Saved shortcuts' : draft ? 'Edit shortcut' : 'Save a shortcut'}</h1>
    {#if mode === 'manage'}<button class="primary" onclick={() => edit()}>Add shortcut</button>{/if}
  </header>
  {#if mode === 'edit'}
    <Editor {apps} {setup} {draft} {project} page={data.page} {save} {busy} />
  {:else}
    <section class="saved" aria-label="Saved shortcuts">
      {#if unavailable}
        <p class="warning" role="status">
          {unavailable}
          {unavailable === 1 ? 'shortcut is' : 'shortcuts are'} unavailable in this version. The original
          data is still on this device. You can add a replacement.
        </p>
      {/if}
      {#each saved as item (item.id)}
        <div class="row">
          <button class="edit" onclick={() => edit(item)} aria-label={'Edit ' + item.name}>
            <Icon
              name={item.kind === 'project' ? 'GitHub' : item.kind === 'server' ? 'server' : 'link'}
            />
            <span class="text"><strong>{item.name}</strong><small>{item.url}</small></span>
          </button>
          {#if deleting === item.id}
            <button id="cancel-delete" onclick={cancelDelete}>Cancel</button>
            <button class="danger" onclick={() => remove(item.id)}>Delete</button>
          {:else}
            <button
              id={'delete-' + item.id}
              class="icon"
              aria-label={'Delete ' + item.name}
              onclick={() => remove(item.id)}
            >
              <Icon name="delete" />
            </button>
          {/if}
        </div>
      {:else}
        <p class="empty">Save a page, GitHub repository or server to open it by name.</p>
      {/each}
    </section>
    <label class="market">
      Amazon default
      <select
        bind:this={market}
        value={defaultMarket}
        disabled={busy}
        onchange={(e) => {
          const code = e.currentTarget.value;
          void run(() => change({ kind: 'market', code }));
        }}
      >
        <option value="">Ask each time</option>
        {#each marketplaces as market (market.code)}
          <option value={market.code}>{market.name} · {market.domain}</option>
        {/each}
      </select>
    </label>
    {#if !data.incognito}
      <div class="learning">
        <label title="Turning this off clears usage scores and keeps your pins.">
          <input
            bind:this={learning}
            type="checkbox"
            checked={prefs.usage !== null}
            disabled={busy}
            onchange={(event) => {
              const enabled = event.currentTarget.checked;
              void run(() => change({ kind: 'learn', enabled }));
            }}
          />
          Suggest frequent pages
        </label>
        {#if prefs.usage && Object.keys(prefs.usage).length}
          <button disabled={busy} onclick={resetUsage}> Reset usage </button>
        {/if}
      </div>
    {/if}
    <footer>
      <span>Saved on this device</span><button onclick={() => run(openShortcuts)}>
        {data.binding || 'Assign shortcut'}
      </button>
    </footer>
  {/if}
{/if}
{#if error}<p role="alert">{error}</p>{/if}
