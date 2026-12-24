<script lang="ts">
  import { onMount } from 'svelte';
  import type { Shortcut } from '../core/types';

  let {
    draft,
    page,
    project,
    save,
    busy,
  }: {
    draft?: Shortcut;
    page?: URL;
    project?: string;
    save: (item: Shortcut) => void;
    busy: boolean;
  } = $props();

  let nameInput: HTMLInputElement;
  let kind = $state<Shortcut['kind']>('link');
  let name = $state('');
  let url = $state('');
  function choose(type: Shortcut['kind']) {
    kind = type;
    name = type === 'project' ? (project?.split('/')[1] ?? '') : '';
    url =
      type === 'project' ? (project ? 'https://github.com/' + project : '') : (page?.href ?? '');
    nameInput.focus();
    nameInput.select();
  }
  onMount(() => {
    if (draft) {
      ({ kind, name, url } = draft);
      nameInput.focus();
    } else choose('link');
  });
  function submit(e: SubmitEvent) {
    e.preventDefault();
    save({ id: draft?.id ?? crypto.randomUUID(), kind, name, url });
  }
</script>

<form onsubmit={submit}>
  {#if !draft}
    <div class="switch">
      <button type="button" aria-pressed={kind === 'link'} onclick={() => choose('link')}>
        Page
      </button>
      <button type="button" aria-pressed={kind === 'project'} onclick={() => choose('project')}>
        GitHub repository
      </button>
    </div>
  {/if}
  <label>
    Name<input
      bind:this={nameInput}
      bind:value={name}
      maxlength="80"
      required
      placeholder={kind === 'project' ? 'kronk' : 'Expenses'}
      autocomplete="off"
    />
  </label>
  <label>
    {kind === 'project' ? 'Repository URL' : 'Page URL'}<textarea
      rows="3"
      bind:value={url}
      required
      spellcheck="false"
      placeholder="https://"></textarea>
  </label>
  {#if kind === 'project'}
    <p>
      Save the repository root to use “{name.trim() || 'kronk'} ci” and “{name.trim() || 'kronk'} releases”
      anywhere.
    </p>
  {:else if /[?#]/.test(url)}
    <p class="warning">Check the full URL for private data or access tokens before saving.</p>
  {/if}
  <div class="actions">
    <small>Stored locally, without encryption</small><button class="primary" disabled={busy}>
      Save
    </button>
  </div>
</form>
