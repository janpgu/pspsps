import { expect, it } from 'vitest';
import { backupOverhead, decryptBackup, encryptBackup, isEncryptedBackup } from '../src/encryption';

const text = JSON.stringify({ name: 'Café 🐈', url: 'https://private.example.org/' });
const passphrase = 'a test phrase with ünicode';
async function backup() {
  const blob = await encryptBackup(text, passphrase);
  return new Uint8Array(await blob.arrayBuffer());
}

it('uses fresh randomness for every export and round trips UTF-8', async () => {
  const bytes = await backup();
  expect(isEncryptedBackup(bytes)).toBe(true);
  expect(isEncryptedBackup(new TextEncoder().encode(text))).toBe(false);
  expect(bytes.byteLength).toBe(new TextEncoder().encode(text).length + backupOverhead);
  expect(bytes).not.toEqual(await backup());
  expect(new TextDecoder().decode(bytes)).not.toContain('private.example.org');
  expect(await decryptBackup(bytes, passphrase)).toEqual(text);
});

it('rejects short passphrases, truncation, tampering and incorrect passphrases', async () => {
  await expect(encryptBackup(text, '    too short    ')).rejects.toThrow('12 characters');
  const bytes = await backup();
  await expect(decryptBackup(bytes.slice(0, backupOverhead), passphrase)).rejects.toThrow(
    'Invalid',
  );
  await expect(decryptBackup(bytes, 'wrong')).rejects.toThrow('Incorrect');
  bytes[backupOverhead] = bytes[backupOverhead]! ^ 1;
  await expect(decryptBackup(bytes, passphrase)).rejects.toThrow('damaged');
});
