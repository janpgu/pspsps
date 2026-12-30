const encoder = new TextEncoder();
const ivBytes = 12;
const saltBytes = 16;
const backupHeader = encoder.encode('pspsps:2\n');
export const backupOverhead = backupHeader.length + saltBytes + ivBytes + 16;

// A fresh 96-bit IV precedes each AES-GCM ciphertext and its 128-bit tag.
export async function encrypt(key: CryptoKey, data: Uint8Array<ArrayBuffer>) {
  const iv = crypto.getRandomValues(new Uint8Array(ivBytes));
  const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  const sealed = new Uint8Array(ivBytes + bytes.byteLength);
  sealed.set(iv);
  sealed.set(new Uint8Array(bytes), ivBytes);
  return sealed;
}

export async function decrypt(key: CryptoKey, sealed: Uint8Array<ArrayBuffer>) {
  const iv = sealed.subarray(0, ivBytes);
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, sealed.subarray(ivBytes));
  return new Uint8Array(bytes);
}

// Version 2 fixes the KDF parameters so an untrusted file cannot set the work factor.
async function backupKey(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBackup(text: string, passphrase: string) {
  if (passphrase.trim().length < 12)
    throw new Error('Use at least 12 characters for your passphrase.');
  const salt = crypto.getRandomValues(new Uint8Array(saltBytes));
  const sealed = await encrypt(await backupKey(passphrase, salt), encoder.encode(text));
  return new Blob([backupHeader, salt, sealed], { type: 'application/octet-stream' });
}

export function isEncryptedBackup(bytes: Uint8Array) {
  return backupHeader.every((value, i) => value === bytes[i]);
}

export async function decryptBackup(bytes: Uint8Array<ArrayBuffer>, passphrase: string) {
  if (!isEncryptedBackup(bytes) || bytes.length <= backupOverhead)
    throw new Error('Invalid encrypted backup.');
  const start = backupHeader.length;
  const key = await backupKey(passphrase, bytes.subarray(start, start + saltBytes));
  try {
    const plain = await decrypt(key, bytes.subarray(start + saltBytes));
    return new TextDecoder('utf-8', { fatal: true }).decode(plain);
  } catch {
    throw new Error('Incorrect passphrase or damaged backup.');
  }
}
