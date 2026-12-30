<script lang="ts">
  import { tick } from 'svelte';
  import type { Catalog } from '../core/types';
  import { readSettings, type Recovery } from '../storage';
  import Backup from './Backup.svelte';

  let {
    revision,
    catalog,
    busy,
    recover,
  }: {
    revision: string;
    catalog: Catalog;
    busy: boolean;
    recover: (request: Recovery) => void;
  } = $props();

  const empty = readSettings({}, false);
  let erasing = $state(false);
  let confirmed = $state(false);

  let cancel = $state<HTMLButtonElement>();

  async function confirmErase() {
    confirmed = false;
    erasing = true;
    await tick();
    cancel?.focus();
  }
</script>

<section aria-labelledby="recover">
  <h1 id="recover">Recover saved shortcuts</h1>
  {#if erasing}
    <p class="warning">
      This permanently deletes your saved shortcuts, servers, pins and preferences from this Chrome
      profile. Your backup files won’t change.
    </p>
    <label>
      <input type="checkbox" disabled={busy} bind:checked={confirmed} /> I understand this can’t be undone.
    </label>
    <div class="actions">
      <button bind:this={cancel} disabled={busy} onclick={() => (erasing = false)}>Cancel</button>
      <button
        class="danger"
        disabled={!confirmed || busy}
        onclick={() => recover({ action: 'erase', revision, confirmed: true })}
      >
        Erase saved data
      </button>
    </div>
  {:else}
    <p>
      pspsps couldn’t unlock your shortcuts. If you can still open them in another Chrome profile,
      export a backup there first.
    </p>
    <Backup
      settings={empty}
      {catalog}
      {busy}
      restore={(backup) => recover({ action: 'restore', revision, backup })}
      erase={confirmErase}
    />
  {/if}
  <a href="./explore.html">Browse built-in shortcuts</a>
</section>

<style>
  section {
    max-width: 560px;
    margin: auto;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 16px;
    padding: 24px 0 16px;
  }
  h1,
  p,
  label,
  .actions,
  a {
    margin: 0 20px 12px;
  }
  h1 {
    font-size: 23px;
    font-weight: 800;
  }
  label,
  a {
    display: block;
  }
  a {
    color: var(--accent);
    margin-bottom: 0;
  }
  section :global(.backup) {
    max-height: none;
    overflow: visible;
    padding-bottom: 12px;
  }
  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
</style>
