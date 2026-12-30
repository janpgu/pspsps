import { expect, it } from 'vitest';
import { compileCatalog } from '../scripts/registry';
import { makeBackup, parseBackup, planImport } from '../src/core/backup';
import { createSearch } from '../src/core/search';
import { readSettings, restorePatch, snapshot, storagePatch } from '../src/storage';

const catalog = compileCatalog();
const cloud = { id: 'hetzner', alias: 'cloud', hidden: false };
const hidden = { id: 'tiktok', alias: '', hidden: true };
const tv = { id: 'jellyfin', alias: 'tv', hidden: false };
const server = {
  kind: 'server',
  service: 'jellyfin',
  name: 'Cinema',
  id: 'a',
  url: 'https://example.org/media/',
};

function search(data: Record<string, unknown>, page?: string, incognito = false) {
  const { saved, prefs } = readSettings(data, incognito);
  return createSearch(catalog, page ? new URL(page) : undefined, saved, '', prefs);
}

it('learns repeat choices for a prefix without recording arbitrary text', () => {
  const initial = search({})('net');
  expect(initial.ambiguous).toBe(true);
  const target = initial.results.find((item) => item.key === 'netflix')!;
  expect(target.choice).toBeDefined();
  const use = { kind: 'use', key: target.key, choice: target.choice } as const;
  const once = storagePatch({}, use);
  expect(search(once)('net').ambiguous).toBe(true);
  const learned = storagePatch(once, use);
  expect(search(learned)('net')).toMatchObject({ ambiguous: false });
  expect(search(learned)('net').results[0]?.key).toBe(target.key);
  expect(search(learned)('ne').ambiguous).toBe(true);
  expect(search(learned)('netcup').results[0]?.key).toBe('netcup');
  expect(search(learned, undefined, true)('net').ambiguous).toBe(true);
  expect(search(learned, 'https://www.netcup.com/help')('net').results[0]?.key).toBe('netcup');
  expect(
    search({
      ...learned,
      'shortcut:a': { id: 'a', name: 'net', kind: 'link', url: 'https://example.org/' },
    })('net').results[0]?.key,
  ).toBe('saved:a');
  expect(Object.keys(learned.choices as object)).toEqual(['netflix/0/3']);
  for (const change of [{ kind: 'reset' }, { kind: 'learn', enabled: false }] as const) {
    const cleared = { ...learned, ...storagePatch(learned, change) };
    expect(cleared.choices).toEqual({});
    expect(search(cleared)('net').ambiguous).toBe(true);
  }
  expect(storagePatch({ usage: null }, use)).toEqual({});
});

it('keeps unresolved stores, server instances and private matches explicit', () => {
  const lookup = search({
    'shortcut:a': server,
    'shortcut:b': { ...server, id: 'b', url: 'https://other.example/' },
  });
  for (const query of ['ama', 'jell', 'cine']) {
    const matches = lookup(query);
    expect(matches.ambiguous).toBe(true);
    expect(matches.results.some((row) => row.choice)).toBe(false);
  }
});

it('resolves public aliases, server setup and private paths without mutating the catalog', () => {
  const services = [cloud, tv];
  const lookup = search({ services });
  expect(lookup('cloud').results[0]?.key).toBe('hetzner');
  expect(lookup('cloud invoices').results[0]?.url).toBe('https://accounts.hetzner.com/invoice');
  expect(lookup('tv').server?.id).toBe('jellyfin');
  const configured = search({ services, 'shortcut:a': server });
  expect(configured('tv').results[0]?.url).toBe(server.url);
  expect(configured('tv libraries').results[0]?.url).toBe(
    server.url + 'web/index.html#/dashboard/libraries',
  );
  expect(configured('tv').ambiguous).toBe(false);
  expect(lookup('hetzner').results[0]?.key).toBe('hetzner');
  expect(search({})('cloud').results[0]?.key).not.toBe('hetzner');
});

it('hides services from contextual suggestions, pins, setup and search until restored', () => {
  const data = { pins: ['tiktok'], services: [hidden, { ...tv, hidden: true }] };
  const lookup = search(data, 'https://www.tiktok.com/@demo');
  expect(lookup('').context).toBeUndefined();
  expect(lookup('').results.some((row) => row.key === 'tiktok')).toBe(false);
  expect(lookup('tiktok').results.some((row) => row.service === 'TikTok')).toBe(false);
  expect(lookup('tv').server).toBeUndefined();
  const restored = {
    ...data,
    ...storagePatch(data, { kind: 'service', preference: { ...hidden, hidden: false } }),
  };
  expect(search(restored)('').results[0]?.key).toBe('tiktok');
});

it('rejects duplicate aliases, malformed preferences and unknown services on import', () => {
  const settings = readSettings({ services: [cloud, hidden] }, false);
  const backup = makeBackup(settings, false);
  const parsed = parseBackup(JSON.stringify(backup), catalog);
  expect(planImport(readSettings({}, false), parsed, 'replace', false).services).toEqual([
    cloud,
    hidden,
  ]);
  const local = readSettings({ services: [{ ...tv, alias: 'CLOUD' }] }, false);
  expect(planImport(local, parsed, 'merge', false).services).toEqual([
    { ...tv, alias: 'CLOUD' },
    hidden,
  ]);
  for (const value of [
    { ...tv, alias: 'CLOUD' },
    { ...tv, alias: '?' },
    { ...tv, id: 'missing' },
    { ...tv, hidden: 'yes' },
    cloud,
  ]) {
    expect(() =>
      parseBackup(
        JSON.stringify({
          ...backup,
          preferences: { ...backup.preferences, services: [cloud, value] },
        }),
        catalog,
      ),
    ).toThrow();
  }
});

it('keeps learned choices out of exported files and clears old preferences on replacement', () => {
  const local = readSettings({ choices: { 'netflix/0/3': 2 }, services: [hidden, cloud] }, false);
  expect(JSON.stringify(makeBackup(local, true))).not.toContain('netflix/0/3');
  const file = JSON.stringify(makeBackup(readSettings({}, false), false));
  const { patch } = restorePatch(
    local,
    { kind: 'restore', mode: 'replace', file, expected: snapshot(local), includeUsage: false },
    catalog,
  );
  expect(patch).toMatchObject({ services: [], choices: {} });
});
