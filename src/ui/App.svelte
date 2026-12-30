<script lang="ts">
  import { tick } from 'svelte';
  import {
    dismiss,
    loadPopup,
    navigate,
    openShortcuts,
    removeShortcut,
    saveMarket,
    saveShortcut,
    updatePreferences,
  } from '../browser';
  import type { Preferences } from '../core/suggestions';
  import { marketplaces } from '../core/amazon';
  import type { Service, Shortcut } from '../core/types';
  import { repository } from '../core/urls';
  import Palette from './Palette.svelte';
  import Editor from './Editor.svelte';
  import Icon from './Icon.svelte';

  let { data }: { data: Awaited<ReturnType<typeof loadPopup>> } = $props();
  let defaultMarket = $derived(data.defaultMarket);
  let prefs = $derived(data.prefs);
  const apps = $derived(data.catalog.services.filter((service) => service.origin === 'server'));
  let setup = $state.raw<Service>();
  let saved = $derived(data.saved);
  let query = $state('');
  let mode = $state<'search' | 'manage' | 'edit'>('search');
  let from = $state<'search' | 'manage'>('search');
  let draft = $state.raw<Shortcut>();
  let deleting = $state('');
  let error = $state('');
  let busy = $state(false);
  let backButton = $state<HTMLButtonElement>();
  const project = $derived(data.page && repository(data.page));

  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await action();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'The operation failed. Try again.';
    } finally {
      busy = false;
    }
  }

  function show(next: 'manage' | 'search') {
    deleting = '';
    error = '';
    mode = next;
    if (next === 'manage') void tick().then(() => backButton?.focus());
  }
  function edit(item?: Shortcut, server?: Service) {
    setup = server;
    from = mode === 'manage' ? 'manage' : 'search';
    draft = item;
    error = '';
    mode = 'edit';
  }
  function back() {
    if (deleting) deleting = '';
    else if (mode === 'search') dismiss();
    else show(mode === 'edit' ? from : 'search');
  }
  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      back();
    }
  }
  function save(item: Shortcut) {
    void run(async () => {
      const next = await saveShortcut(item);
      saved = [next, ...saved.filter((entry) => entry.id !== next.id)];
      show(setup && item.kind === 'server' ? 'search' : 'manage');
    });
  }
  function changePreferences(change: Partial<Preferences>) {
    return run(async () => {
      await updatePreferences(change);
      prefs = { ...prefs, ...change };
    });
  }
  function togglePin(key: string) {
    const pins = prefs.pins.includes(key)
      ? prefs.pins.filter((id) => id !== key)
      : [...prefs.pins, key];
    return changePreferences({ pins });
  }
  function remove(id: string) {
    if (deleting !== id) {
      deleting = id;
      return;
    }
    void run(async () => {
      const pins = await removeShortcut(id);
      prefs = { ...prefs, pins };
      saved = saved.filter((entry) => entry.id !== id);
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
    <section class="saved">
      {#each saved as item (item.id)}
        <div class="row">
          <button class="edit" onclick={() => edit(item)} aria-label={'Edit ' + item.name}>
            <Icon
              name={item.kind === 'project' ? 'GitHub' : item.kind === 'server' ? 'server' : 'link'}
            />
            <span class="text"><strong>{item.name}</strong><small>{item.url}</small></span>
          </button>
          {#if deleting === item.id}
            <button onclick={() => (deleting = '')}>Cancel</button>
            <button class="danger" onclick={() => remove(item.id)}>Delete</button>
          {:else}
            <button class="icon" aria-label={'Delete ' + item.name} onclick={() => remove(item.id)}>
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
        value={defaultMarket}
        disabled={busy}
        onchange={(e) => {
          const code = e.currentTarget.value;
          void run(async () => {
            await saveMarket(code);
            defaultMarket = code;
          });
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
            type="checkbox"
            checked={prefs.usage !== null}
            disabled={busy}
            onchange={(event) =>
              changePreferences({ usage: event.currentTarget.checked ? {} : null })}
          />
          Suggest frequent pages
        </label>
        {#if prefs.usage && Object.keys(prefs.usage).length}
          <button disabled={busy} onclick={() => changePreferences({ usage: {} })}>
            Reset usage
          </button>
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
