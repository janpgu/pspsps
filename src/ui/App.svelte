<script lang="ts">
  import { tick } from 'svelte';
  import {
    dismiss,
    loadPopup,
    navigate,
    openShortcuts,
    removeShortcut,
    saveShortcut,
  } from '../browser';
  import type { Shortcut } from '../core/types';
  import { repository } from '../core/urls';
  import Palette from './Palette.svelte';
  import Editor from './Editor.svelte';
  import Icon from './Icon.svelte';

  let { data }: { data: Awaited<ReturnType<typeof loadPopup>> } = $props();
  let saved = $derived(data.saved);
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
  function edit(item?: Shortcut) {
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
      show('manage');
    });
  }
  function remove(id: string) {
    if (deleting !== id) {
      deleting = id;
      return;
    }
    void run(async () => {
      await removeShortcut(id);
      saved = saved.filter((entry) => entry.id !== id);
      show('manage');
    });
  }
</script>

<svelte:window onkeydown={keydown} />
{#if mode === 'search'}
  {#if !data.binding}
    <button class="notice" onclick={() => run(openShortcuts)}>
      Assign a shortcut to open Jump in the center of the page →
    </button>
  {/if}
  <Palette
    catalog={data.catalog}
    page={data.page}
    {saved}
    open={(url, newTab) => run(() => navigate(data.tabId, url, newTab))}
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
    <Editor {draft} {project} page={data.page} {save} {busy} />
  {:else}
    <section class="saved">
      {#each saved as item (item.id)}
        <div class="row">
          <button class="edit" onclick={() => edit(item)} aria-label={'Edit ' + item.name}>
            <Icon name={item.kind === 'link' ? 'link' : 'GitHub'} />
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
        <p class="empty">Save a page or a GitHub repository to open it by name.</p>
      {/each}
    </section>
    <footer>
      <span>Saved on this device</span><button onclick={() => run(openShortcuts)}>
        {data.binding || 'Assign shortcut'}
      </button>
    </footer>
  {/if}
{/if}
{#if error}<p role="alert">{error}</p>{/if}
