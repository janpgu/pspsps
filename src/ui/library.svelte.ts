import { onMount } from 'svelte';
import { loadSettings, readSettings, updateSettings, type Change, type Restore } from '../storage';

export function useLibrary({
  settings: initial,
  incognito,
}: {
  settings: ReturnType<typeof readSettings>;
  incognito: boolean;
}) {
  let settings = $state.raw(initial);
  let busy = $state(false);
  let error = $state('');

  async function refresh() {
    settings = readSettings(await loadSettings(), incognito);
  }

  onMount(() => {
    function changed(changes: Record<string, chrome.storage.StorageChange>) {
      if (!busy && changes.encrypted?.newValue) {
        void refresh().catch(() => {
          error = 'Reopen pspsps to refresh your shortcuts.';
        });
      }
    }
    chrome.storage.local.onChanged.addListener(changed);
    return () => chrome.storage.local.onChanged.removeListener(changed);
  });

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

  async function change(action: Change | Restore) {
    await updateSettings(action);
    await refresh();
  }

  function togglePin(key: string) {
    const pinned = !settings.prefs.pins.includes(key);
    return run(() => change({ kind: 'pin', key, pinned }));
  }

  return {
    get settings() {
      return settings;
    },
    get busy() {
      return busy;
    },
    get error() {
      return error;
    },
    clearError() {
      error = '';
    },
    run,
    change,
    togglePin,
  };
}
