<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { dismiss } from '../launch';
  import { type popupData, navigate, openExplore, openShortcuts } from '../browser';
  import { useLibrary } from './library.svelte';
  import ServiceView from './ServiceView.svelte';
  import Midnight from './Midnight.svelte';
  import type { Result } from '../core/resolve';
  import { marketplaces } from '../core/amazon';
  import type { Service, Shortcut } from '../core/types';
  import { repository } from '../core/urls';
  import Backup from './Backup.svelte';
  import Services from './Services.svelte';
  import Profile from './Profile.svelte';
  import type { Restore } from '../storage';
  import Palette from './Palette.svelte';
  import Editor from './Editor.svelte';
  import Icon from './Icon.svelte';

  let { data, initialQuery }: { data: ReturnType<typeof popupData>; initialQuery: string } =
    $props();
  const library = useLibrary(untrack(() => data));
  const { run, change, togglePin } = library;
  const busy = $derived(library.busy);
  const readOnly = $derived(!!library.recovery);
  const error = $derived(library.error);
  let service = $state.raw<Service>();
  let notice = $state('');
  let blink = $state(false);
  const { saved, defaultMarket, prefs, unavailable, username } = $derived(library.settings);
  const apps = $derived(data.catalog.services.filter((service) => service.origin === 'server'));
  let setup = $state.raw<Service>();
  let query = $state(untrack(() => initialQuery));
  let mode = $state<'search' | 'manage' | 'edit' | 'backup' | 'profile' | 'services'>('search');
  let from = $state<'search' | 'manage'>('search');
  let draft = $state.raw<Shortcut>();
  let deleting = $state('');
  const titles = $derived({
    services: 'Aliases & hidden services',
    backup: 'Back up & restore',
    profile: 'GitHub profile',
    manage: 'Saved shortcuts',
    edit: draft ? 'Edit shortcut' : 'Teach pspsps',
  });

  let learning: HTMLInputElement | undefined = $state();
  let backButton = $state<HTMLButtonElement>();
  const project = $derived(data.page && repository(data.page));

  function open(result: Result, newTab: boolean) {
    void run(async () => {
      await navigate(data.tabId, result, newTab, saved, !readOnly && prefs.usage !== null);
      dismiss();
    });
  }

  function show(next: 'manage' | 'search' | 'services', focusId?: string) {
    deleting = '';
    library.clearError();
    notice = '';
    blink = false;
    mode = next;
    if (next === 'manage')
      void tick().then(() =>
        ((focusId && document.getElementById(focusId)) || backButton)?.focus(),
      );
  }
  function profile() {
    from = mode === 'manage' ? 'manage' : 'search';
    deleting = '';
    library.clearError();
    mode = 'profile';
  }
  function saveProfile(value: string) {
    void run(async () => {
      await change({ kind: 'profile', username: value });
      show(from, 'profile');
      blink = true;
    });
  }
  function restore(request: Restore) {
    void run(async () => {
      await change(request);
      show('manage', 'backup');
      blink = true;
      notice = 'Backup restored.';
    });
  }
  function edit(item?: Shortcut, site?: Service) {
    deleting = '';
    setup = site;
    from = mode === 'manage' ? 'manage' : 'search';
    draft = item;
    library.clearError();
    notice = '';
    blink = false;
    mode = 'edit';
  }
  function back() {
    if (deleting) cancelDelete();
    else if (readOnly && !service) dismiss();
    else if (mode === 'search' && service) {
      service = undefined;
      library.clearError();
    } else if (mode === 'search') dismiss();
    else if (mode === 'backup' || mode === 'services') show('manage', mode);
    else if (mode === 'profile') show(from, 'profile');
    else if (mode === 'edit') show(from, draft ? 'edit-' + draft.id : 'add');
    else show('search');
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
      show(service || (setup && item.kind === 'server') ? 'search' : 'manage', 'edit-' + item.id);
      blink = true;
      if (!draft && item.kind === 'link')
        notice = 'Try typing “' + item.name.trim().replace(/\s+/g, ' ') + '” from any tab.';
    });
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
      const position = saved.findIndex((item) => item.id === id);
      await change({ kind: 'remove', id });
      const next = saved[position] ?? saved[position - 1];
      show('manage', next ? 'edit-' + next.id : 'add');
      notice = 'Shortcut deleted.';
    });
  }
</script>

<svelte:window onkeydown={keydown} />
{#if readOnly}
  <div class="recovery">
    <span role="alert">Could not decrypt saved data. Built-in shortcuts still work.</span>
    {#if data.incognito}
      <span>Open pspsps in a regular window to recover your shortcuts.</span>
    {:else}
      <button class="primary" onclick={() => run(() => openExplore(true))}>
        Recover shortcuts
      </button>
    {/if}
  </div>
{:else if mode === 'manage'}
  <Midnight full {blink} />
{:else if mode === 'backup'}
  <Midnight {blink} />
{/if}
{#if mode === 'search' && service}
  <Midnight {blink} />
  <ServiceView
    {service}
    page={data.page}
    {saved}
    {defaultMarket}
    {username}
    {profile}
    pins={prefs.pins}
    {readOnly}
    {togglePin}
    {open}
    {back}
    setup={() => edit(undefined, service)}
  />
{:else if mode === 'search' || readOnly}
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
    {username}
    {profile}
    {prefs}
    {readOnly}
    {togglePin}
    bind:query
    setup={(server) => edit(undefined, server)}
    {open}
    {blink}
    welcome={data.welcome}
    browse={(site) => (service = site)}
    explore={() => run(openExplore)}
    manage={() => show('manage')}
    add={() => edit()}
  />
{:else}
  <header>
    <button class="icon" bind:this={backButton} aria-label="Back" onclick={back}>
      <Icon name="back" />
    </button>
    <h1>{titles[mode]}</h1>
    {#if mode === 'manage'}<button id="add" class="primary" onclick={() => edit()}>
        Add shortcut
      </button>{/if}
  </header>
  {#if mode === 'backup'}
    <Backup settings={library.settings} catalog={data.catalog} {busy} {restore} bind:blink />
  {:else if mode === 'services'}
    <Services
      services={data.catalog.services}
      preferences={prefs.services}
      {busy}
      clearError={library.clearError}
      save={async (preference) => {
        await run(() => change({ kind: 'service', preference }));
      }}
      error={library.error}
    />
  {:else if mode === 'profile'}
    <Profile {username} {busy} save={saveProfile} />
  {:else if mode === 'edit'}
    <Editor title={data.title} {apps} {setup} {draft} {project} page={data.page} {save} {busy} />
  {:else}
    <section class="saved" aria-label="Saved shortcuts">
      {#if notice}<p class="confirmation" role="status">{notice}</p>{/if}
      {#if unavailable}
        <p class="warning" role="status">
          {unavailable}
          {unavailable === 1 ? 'shortcut is' : 'shortcuts are'} unavailable in this version. The original
          data is still on this device. You can add a replacement.
        </p>
      {/if}
      {#each saved as item (item.id)}
        <div class="row">
          <button
            class="edit"
            id={'edit-' + item.id}
            onclick={() => edit(item)}
            aria-label={'Edit ' + item.name}
          >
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
    <div class="market">
      <button id="services" onclick={() => show('services')}>Aliases &amp; hidden services</button>
      <span>{prefs.services?.filter((entry) => entry.hidden).length ?? 0} hidden</span>
    </div>
    <div class="market">
      GitHub profile<button
        id="profile"
        aria-label={username ? 'Edit GitHub profile @' + username : 'Set up GitHub profile'}
        title="Edit GitHub profile"
        onclick={profile}
      >
        {username ? '@' + username : 'Set up'}
      </button>
    </div>
    <label class="market">
      Amazon default
      <select
        value={defaultMarket}
        disabled={busy}
        onchange={(e) => {
          const select = e.currentTarget;
          const code = select.value;
          void run(async () => {
            try {
              await change({ kind: 'market', code });
            } finally {
              select.value = library.settings.defaultMarket;
            }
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
        <label
          title="Learn frequent pages and repeated search choices. Turning this off clears both scores and keeps your pins."
        >
          <input
            bind:this={learning}
            type="checkbox"
            checked={prefs.usage !== null}
            disabled={busy}
            onchange={(event) => {
              const enabled = event.currentTarget.checked;
              void run(async () => {
                try {
                  await change({ kind: 'learn', enabled });
                } finally {
                  if (learning) learning.checked = library.settings.prefs.usage !== null;
                }
              });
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
      {#if !data.incognito}<button
          id="backup"
          onclick={() => {
            blink = false;
            deleting = '';
            library.clearError();
            mode = 'backup';
            void tick().then(() => backButton?.focus());
          }}
        >
          Back up &amp; restore
        </button>{:else}<span>Saved on this device</span>{/if}<button
        onclick={() => run(openShortcuts)}
      >
        {data.binding || 'Assign shortcut'}
      </button>
    </footer>
  {/if}
{/if}
{#if error}<p role="alert">{error}</p>{/if}

<style>
  .recovery {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    background: var(--hover);
    padding: 10px 16px;
    font-size: 13px;
  }
  .recovery [role='alert'] {
    flex: 1 1 200px;
    padding: 0;
  }
</style>
