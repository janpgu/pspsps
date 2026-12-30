<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { backupOverhead, decryptBackup, encryptBackup, isEncryptedBackup } from '../encryption';
  import {
    makeBackup,
    maxBackupBytes,
    parseBackup,
    pinLabel,
    planImport,
    type Backup,
    type ImportMode,
  } from '../core/backup';
  import type { Catalog, Settings } from '../core/types';
  import { snapshot, type Restore } from '../storage';

  let {
    settings,
    catalog,
    busy,
    restore,
    erase,
    blink = $bindable(false),
  }: {
    settings: Settings;
    catalog: Catalog;
    busy: boolean;
    restore: (request: Restore) => void;
    erase?: () => void;
    blink?: boolean;
  } = $props();
  let withScores = $state(false);
  let importScores = $state(false);
  let mode = $state<ImportMode>(untrack(() => (erase ? 'replace' : 'merge')));
  let confirmed = $state(false);
  let preview = $state.raw<{ text: string; file: Backup; local: Settings; name: string }>();
  let error = $state('');
  let status = $state('');
  let loading = $state(false);
  let prompt = $state.raw<
    { action: 'export' } | { action: 'unlock'; bytes: Uint8Array<ArrayBuffer>; name: string }
  >();
  let passphrase = $state('');
  let confirmation = $state('');
  let passwordField = $state<HTMLInputElement>();
  let picker = $state<HTMLInputElement>();
  let heading = $state<HTMLHeadingElement>();
  let previewHeading = $state<HTMLHeadingElement>();
  const label = $derived(
    preview && pinLabel(catalog, preview.file.shortcuts, preview.file.preferences.githubUsername),
  );
  // An edited server can leave pins for its former service in local storage.
  const available = $derived(pinLabel(catalog, settings.saved, settings.username));
  const pins = $derived(settings.prefs.pins.filter(available));
  const plan = $derived(preview && planImport(preview.local, preview.file, mode, importScores));
  const stale = $derived(!!preview && snapshot(preview.local) !== snapshot(settings));
  const conflictCount = $derived(plan?.rows.filter((row) => row.conflict).length ?? 0);
  const duplicateCount = $derived(
    plan?.rows.filter((row) => row.status === 'Duplicate').length ?? 0,
  );

  function count(n: number, noun: string) {
    return n + ' ' + noun + (n === 1 ? '' : 's');
  }
  function reset() {
    status = '';
    error = '';
    blink = false;
    confirmed = false;
    preview = undefined;
    prompt = undefined;
    passphrase = confirmation = '';
    mode = erase ? 'replace' : 'merge';
    importScores = false;
  }
  async function review(text: string, name: string) {
    preview = { text, file: parseBackup(text, catalog), local: settings, name };
    prompt = undefined;
    await tick();
    previewHeading?.focus();
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!prompt || loading) return;
    error = '';
    loading = true;
    try {
      if (prompt.action === 'unlock') {
        await review(await decryptBackup(prompt.bytes, passphrase), prompt.name);
        return;
      }
      if (passphrase !== confirmation) throw new Error('The passphrases do not match.');
      const backup = makeBackup(settings, withScores);
      backup.pins = pins;
      if (backup.usage)
        backup.usage = Object.fromEntries(
          Object.entries(backup.usage).filter(([key]) => available(key)),
        );
      const text = JSON.stringify(backup);
      parseBackup(text, catalog);
      const url = URL.createObjectURL(await encryptBackup(text, passphrase));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pspsps-' + new Date().toISOString().slice(0, 10) + '.pspsps';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      reset();
      await tick();
      heading?.focus();
      status = 'Backup ready. Check your downloads.';
      blink = true;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not prepare your backup.';
      passwordField?.focus();
    } finally {
      loading = false;
      if (!prompt) passphrase = confirmation = '';
    }
  }

  async function select(event: Event & { currentTarget: HTMLInputElement }) {
    delete event.currentTarget.dataset.choosing;
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = '';
    reset();
    loading = true;
    try {
      if (file.size > maxBackupBytes + backupOverhead)
        throw new Error('Choose a backup smaller than 5 MB.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (isEncryptedBackup(bytes)) {
        prompt = { action: 'unlock', bytes, name: file.name };
        await tick();
        passwordField?.focus();
      } else {
        await review(new TextDecoder().decode(bytes), file.name);
      }
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not read the backup.';
    } finally {
      loading = false;
    }
  }

  function apply() {
    if (!preview || stale || (mode === 'replace' && !confirmed)) return;
    restore({
      kind: 'restore',
      file: preview.text,
      expected: snapshot(preview.local),
      mode,
      includeUsage: importScores,
    });
  }
</script>

<section class="saved backup" aria-label="Back up and restore">
  {#if prompt}
    <form onsubmit={submit}>
      <h2>{prompt.action === 'export' ? 'Protect your backup' : 'Unlock backup'}</h2>
      {#if prompt.action === 'export'}
        <p>
          Use at least 12 characters. Keep the passphrase somewhere safe. It can’t be recovered.
        </p>
      {:else}
        <p>{prompt.name}</p>
      {/if}
      <label>
        Backup passphrase
        <input
          bind:this={passwordField}
          type="password"
          autocomplete="off"
          required
          bind:value={passphrase}
          readonly={loading}
        />
      </label>
      {#if prompt.action === 'export'}
        <label>
          Confirm passphrase
          <input
            type="password"
            autocomplete="off"
            required
            bind:value={confirmation}
            readonly={loading}
          />
        </label>
      {/if}
      <div class="actions">
        <button
          type="button"
          disabled={loading}
          onclick={async () => {
            reset();
            await tick();
            heading?.focus();
          }}
        >
          Cancel
        </button>
        <button class="primary" disabled={loading || !!settings.unavailable} type="submit">
          {loading ? 'Working…' : prompt.action === 'export' ? 'Download backup' : 'Unlock backup'}
        </button>
      </div>
    </form>
  {:else if preview && plan}
    <h2 tabindex="-1" bind:this={previewHeading}>{preview.name}</h2>
    {#if !erase}
      <div class="switch" role="group" aria-label="Import mode">
        <button
          aria-pressed={mode === 'merge'}
          onclick={() => {
            mode = 'merge';
            confirmed = false;
          }}
        >
          Merge
        </button>
        <button aria-pressed={mode === 'replace'} onclick={() => (mode = 'replace')}>
          Replace
        </button>
      </div>
    {/if}
    {#if stale}
      <p class="warning" role="alert">
        Your saved data changed. Choose the file again to review it.
      </p>
    {:else if mode === 'merge'}
      <p>Keep existing shortcuts and preferences. Add new shortcuts and pins.</p>
      <p>
        {plan.shortcuts.length - preview.local.saved.length} new · {count(
          duplicateCount,
          'duplicate',
        )} · {count(conflictCount, 'conflict')} skipped
      </p>
    {:else}
      <p class="warning">
        {#if erase}
          Restoring this backup permanently replaces the unreadable data. Changes since the backup
          will be lost.
        {:else}
          Replace {count(settings.saved.length, 'local shortcut')}, {count(
            settings.prefs.pins.length,
            'pin',
          )}, preferences and usage scores with this backup.
        {/if}
      </p>
      <label class="warning">
        <input type="checkbox" bind:checked={confirmed} /> I understand this replaces my saved data.
      </label>
    {/if}
    <p>
      <strong>After import</strong> · {count(plan.shortcuts.length, 'shortcut')} · {count(
        plan.pins.length,
        'pin',
      )}
    </p>
    <p>
      Amazon · {plan.defaultMarket.toUpperCase() || 'Ask each time'}<br />
      GitHub · {plan.username ? '@' + plan.username : 'No profile'}<br />
      Frequent suggestions · {plan.usage === null ? 'Off' : 'On'}
    </p>
    {#if plan.services.length}
      <details>
        <summary>Service preferences after import ({plan.services.length})</summary>
        {#each plan.services as entry (entry.id)}
          <div class="title">
            {catalog.services.find((site) => site.id === entry.id)?.name}
            <span class="meta">{entry.alias} {entry.hidden ? '· Hidden' : ''}</span>
          </div>
        {/each}
      </details>
    {/if}
    {#if plan.pinRows.length}
      <details>
        <summary>Pins in this backup ({plan.pinRows.length})</summary>
        {#each plan.pinRows as pin (pin.key)}
          <div class="title">{label?.(pin.key)}<span class="meta">{pin.status}</span></div>
        {/each}
      </details>
    {/if}
    {#if preview.file.usage && plan.usage !== null}
      <label><input type="checkbox" bind:checked={importScores} /> Import usage scores</label>
    {/if}
    {#if plan.rows.some((row) => row.item.url.startsWith('http:'))}
      <p class="warning">
        HTTP servers use unencrypted connections. Only import addresses you trust.
      </p>
    {/if}
    {#each plan.rows as { item, status: action, conflict } (item.id)}
      <div class="entry">
        <div class="title">
          <strong>{item.name}</strong>
          {item.kind === 'server' ? item.service : item.kind}<span class="meta">{action}</span>
        </div>
        <small>{item.url}</small>
        {#if conflict}<small>Keeping {conflict.name} · {conflict.url}</small>{/if}
      </div>
    {/each}
    <div class="actions">
      <button
        disabled={busy}
        onclick={async () => {
          reset();
          await tick();
          heading?.focus();
        }}
      >
        Cancel
      </button>
      <button
        class="primary"
        disabled={busy || stale || (mode === 'replace' && !confirmed)}
        onclick={apply}
      >
        {mode === 'merge' ? 'Merge backup' : 'Replace data'}
      </button>
    </div>
  {:else}
    {#if !erase}
      <h2>Export a backup</h2>
      <p>
        {count(settings.saved.length, 'shortcut')} · {count(pins.length, 'pin')} · Preferences
      </p>
      {#if pins.length !== settings.prefs.pins.length}
        <p class="warning">Pins for unavailable destinations will be left out.</p>
      {/if}
      <p>Protect your shortcuts and preferences with a passphrase you choose.</p>
      {#if settings.prefs.usage && Object.keys(settings.prefs.usage).length}
        <label><input type="checkbox" bind:checked={withScores} /> Include usage scores</label>
        <p>Learned search choices always stay on this device.</p>
      {/if}
      {#if settings.unavailable}
        <p class="warning">
          Some shortcuts are unavailable. Update pspsps before backing up or restoring.
        </p>
      {/if}
      <button
        class="primary"
        onclick={async () => {
          reset();
          prompt = { action: 'export' };
          await tick();
          passwordField?.focus();
        }}
        disabled={loading || !!settings.unavailable}
      >
        Export backup
      </button>
      {#if status}<p role="status">{status}</p>{/if}
      <hr />
    {/if}
    <h2 tabindex="-1" bind:this={heading}>Restore a backup</h2>
    <p>Choose an encrypted backup or an older JSON file to preview it.</p>
    <input
      type="file"
      hidden
      bind:this={picker}
      accept=".pspsps,.json,application/json"
      oncancel={(event) => delete event.currentTarget.dataset.choosing}
      onchange={select}
    />
    <button
      class="choose"
      disabled={loading || !!settings.unavailable}
      onclick={() => {
        if (picker) {
          picker.dataset.choosing = 'true';
          picker.click();
        }
      }}
    >
      {loading ? 'Reading…' : 'Choose backup'}
    </button>
    {#if erase}
      <hr />
      <h2>Start over</h2>
      <p>Without a backup, you can erase the unreadable data and save new shortcuts.</p>
      <button class="danger" disabled={loading || busy} onclick={erase}>Reset saved data…</button>
    {/if}
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</section>

<style>
  .backup {
    padding: 14px 20px 0;
    font-size: 13px;
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  summary {
    cursor: pointer;
    color: var(--accent);
    font-weight: 700;
  }
  details {
    margin-bottom: 12px;
  }
  details .title {
    padding: 4px 0;
  }
  h2 {
    color: var(--ink);
    font-size: 16px;
    margin: 0 0 10px;
    outline: none;
  }
  p {
    margin: 8px 0 12px;
  }
  .choose {
    border: 1px solid var(--line);
    font-weight: 700;
    color: var(--accent);
  }
  form {
    padding: 0;
    gap: 12px;
  }
  form h2,
  form p,
  form label {
    margin: 0;
  }
  form input {
    color: var(--ink);
  }
  label:has(input[type='checkbox']) {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 14px 0;
  }
  input {
    accent-color: var(--accent);
    margin: 0;
  }
  hr {
    border: 0;
    border-top: 1px solid var(--line);
    margin: 20px 0;
  }
  .entry {
    border-top: 1px solid var(--line);
    padding: 10px 0;
  }
  .actions {
    background: var(--surface);
    border-top: 1px solid var(--line);
    position: sticky;
    bottom: 0;
    padding: 10px 0;
  }
  .choose,
  [role='alert'] {
    margin-bottom: 16px;
  }

  button:disabled {
    opacity: 0.55;
    cursor: default;
  }
  [role='alert'] {
    padding: 0;
  }
  [role='status'] {
    color: var(--accent);
  }
</style>
