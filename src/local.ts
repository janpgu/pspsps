import { decrypt, encrypt } from './encryption';

type Records = Record<string, unknown>;
const version = 2;
export class UnreadableSettings extends Error {
  constructor(readonly revision: string) {
    super('Could not decrypt saved data. Open pspsps again to recover your shortcuts.');
  }
}

async function unreadable(encrypted: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify([encrypted]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return new UnreadableSettings(btoa(String.fromCharCode(...new Uint8Array(digest))));
}

// IndexedDB can persist a non-extractable CryptoKey without exporting its bytes to extension storage.
function profileKey(create: true): Promise<CryptoKey>;
function profileKey(create: false): Promise<CryptoKey | undefined>;
async function profileKey(create: boolean) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('pspsps', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('keys');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const request = db.transaction('keys').objectStore('keys').get('settings');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    if (existing) return existing;
    if (!create) return;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('keys', 'readwrite', { durability: 'strict' });
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore('keys').add(key, 'settings');
    });
    return key;
  } finally {
    db.close();
  }
}

async function save(key: CryptoKey, data: Records, legacy: string[] = []) {
  // Compress before encryption so Base64 overhead doesn't crowd out large legacy libraries.
  const compressed = new Blob([JSON.stringify(data)])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  const bytes = await encrypt(key, new Uint8Array(await new Response(compressed).arrayBuffer()));
  // chrome.storage only accepts JSON. Chunk the conversion to stay below the argument limit.
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768)
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const storage = chrome.storage.local;
  // Overwrite plaintext in the same write as the encrypted snapshot, even if cleanup is interrupted.
  await storage.set({
    ...Object.fromEntries(legacy.map((name) => [name, null])),
    storageVersion: version,
    encrypted: btoa(binary),
  });
  if (legacy.length)
    await storage
      .remove(legacy)
      .catch(() => console.warn('Could not remove empty settings records.'));
}

async function unlock(encrypted: unknown) {
  const key = await profileKey(false);
  if (!key || typeof encrypted !== 'string') throw await unreadable(encrypted);
  try {
    const binary = atob(encrypted);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    const plain = new Blob([await decrypt(key, bytes)])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    const data: Records = await new Response(plain).json();
    return { data, key };
  } catch {
    throw await unreadable(encrypted);
  }
}

async function load() {
  const { storageVersion, encrypted, ...legacy } = await chrome.storage.local.get(null);
  if (storageVersion === version) return unlock(encrypted);
  if (encrypted !== undefined || (storageVersion !== undefined && storageVersion !== 1))
    throw new Error('Update pspsps before changing settings saved by a different version.');
  const key = await profileKey(true);
  const names = Object.keys(legacy);
  if (names.length) await save(key, legacy, names);
  return { data: legacy, key };
}

// The service worker owns the key, including for embedded and incognito views.
export function readLocal() {
  return navigator.locks.request('pspsps-settings', async () => (await load()).data);
}

// Never clear storage first. A failed restore must leave the original snapshot intact.
export function recoverLocal(revision: string, replacement: Records) {
  return navigator.locks.request('pspsps-settings', async () => {
    try {
      const { storageVersion, encrypted } = await chrome.storage.local.get([
        'storageVersion',
        'encrypted',
      ]);
      if (storageVersion === version) await unlock(encrypted);
    } catch (error) {
      if (!(error instanceof UnreadableSettings)) throw error;
      if (error.revision === revision) return save(await profileKey(true), replacement);
    }
    throw new Error('Your saved data changed. Reopen pspsps before trying again.');
  });
}

export function editLocal(edit: (data: Records) => Promise<boolean>) {
  return navigator.locks.request('pspsps-settings', async () => {
    const { data, key } = await load();
    if (await edit(data)) await save(key, data);
  });
}
