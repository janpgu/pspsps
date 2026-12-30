import { expect, it } from 'vitest';
import { compileCatalog } from '../scripts/registry';
import { makeBackup, maxBackupBytes, parseBackup, planImport } from '../src/core/backup';
import { readSettings, restorePatch, snapshot, storagePatch, type Restore } from '../src/storage';

const catalog = compileCatalog();
const link = { kind: 'link', id: 'a', name: 'Letters', url: 'https://example.org/' };
const server = {
  kind: 'server',
  service: 'sonarr',
  name: 'TV',
  url: 'http://nas.example:8989/tv/',
  id: 's',
};
const repo = { kind: 'project', id: 'r', name: 'Work', url: 'https://github.com/org/project' };
const data = {
  'shortcut:a': link,
  'shortcut:s': server,
  'shortcut:r': repo,
  pins: [
    'saved:a',
    'saved:s:sonarr:queue',
    'saved:r:github:actions',
    'github:profile',
    'github:actions',
    'amazon:de',
    'amazon:orders:uk',
  ],
  amazonMarket: 'it',
  githubUsername: 'octocat',
  usage: { 'saved:a': 3, 'spotify:plan': 2 },
  welcomed: true,
  storageVersion: 1,
};
const settings = readSettings(data, false);
const backup = makeBackup(settings, false);
const parse = (input: unknown) => parseBackup(JSON.stringify(input), catalog);
const request: Restore = {
  kind: 'restore',
  file: JSON.stringify(backup),
  expected: snapshot(settings),
  mode: 'replace',
  includeUsage: false,
};

it('round trips a portable file, excluding internal state and usage by default', () => {
  expect(parse(backup)).toEqual({
    format: 'pspsps',
    version: 1,
    shortcuts: [link, server, repo],
    pins: data.pins,
    preferences: { amazonMarket: 'it', githubUsername: 'octocat', suggestFrequent: true },
  });
  expect(parse(makeBackup(settings, true)).usage).toEqual(data.usage);
  const optedOut = makeBackup(readSettings({ ...data, usage: null }, false), true);
  expect(optedOut).not.toHaveProperty('usage');
  expect(planImport(readSettings({}, false), optedOut, 'merge', true).usage).toBeNull();
  expect(planImport(settings, parse(makeBackup(settings, true)), 'replace', false).usage).toEqual(
    {},
  );
});

it('merges idempotently and remaps pins and usage without redirecting conflicts', () => {
  const local = readSettings(
    {
      'shortcut:local': { ...link, name: 'letters', id: 'local' },
      'shortcut:s': { ...server, url: 'https://different.example/' },
      'shortcut:z': { ...repo, id: 'z', url: 'https://github.com/org/other' },
      pins: ['gmail:filters'],
      usage: { 'spotify:plan': 7 },
      githubUsername: 'other',
      amazonMarket: 'de',
    },
    false,
  );
  const plan = planImport(local, parse(makeBackup(settings, true)), 'merge', true);
  expect(plan.rows.map((row) => row.status)).toEqual(['Duplicate', 'Conflict', 'Conflict']);
  expect(plan.shortcuts).toEqual(local.saved);
  expect(plan.pins).toEqual([
    'gmail:filters',
    'saved:local',
    'github:actions',
    'amazon:de',
    'amazon:orders:uk',
  ]);
  expect(plan.usage).toEqual({ 'saved:local': 3, 'spotify:plan': 7 });
  expect(plan.username).toBe('other');
  expect(plan.defaultMarket).toBe('de');
  expect(planImport(settings, parse(backup), 'merge', false).shortcuts).toEqual(settings.saved);
});

it('preserves local opt-out and remaps server and project pins across different IDs', () => {
  const local = readSettings(
    {
      'shortcut:media': { ...server, id: 'media' },
      'shortcut:project': { ...repo, id: 'project' },
      usage: null,
    },
    false,
  );
  const plan = planImport(local, parse(makeBackup(settings, true)), 'merge', true);
  expect(plan.usage).toBeNull();
  expect(plan.pins).toContain('saved:media:sonarr:queue');
  expect(plan.pins).toContain('saved:project:github:actions');
  expect(plan.shortcuts).toHaveLength(3);
});

it('replaces only portable state in one patch, even if cleanup has not run yet', () => {
  const incoming = makeBackup(
    readSettings({ 'shortcut:other': { ...link, id: 'other' }, usage: null }, false),
    false,
  );
  const { patch, retired } = restorePatch(
    settings,
    { ...request, file: JSON.stringify(incoming) },
    catalog,
  );
  expect(retired).toEqual(['shortcut:a', 'shortcut:s', 'shortcut:r']);
  const next = readSettings({ ...data, ...patch }, false);
  expect(next).toMatchObject({
    saved: incoming.shortcuts,
    username: '',
    defaultMarket: '',
    unavailable: 0,
    prefs: { usage: null, pins: [] },
  });
  expect(patch).not.toHaveProperty('welcomed');
});

it('rejects stale previews, unreadable records and tampered requests before writing', () => {
  expect(() => restorePatch(readSettings({ ...data, pins: [] }, false), request, catalog)).toThrow(
    'changed',
  );
  expect(() =>
    restorePatch(readSettings({ ...data, 'shortcut:x': null }, false), request, catalog),
  ).toThrow('unavailable');
  expect(() => restorePatch(settings, { ...request, file: '{}' }, catalog)).toThrow('pspsps');
  expect(() => parseBackup('invalid', catalog)).toThrow('JSON');
  expect(() => parseBackup(' '.repeat(maxBackupBytes + 1), catalog)).toThrow('5 MB');
});

it.each([
  { format: 'other' },
  { version: 2 },
  { shortcuts: null },
  { shortcuts: [link, link] },
  { shortcuts: [{ ...link, id: 'bad:key' }] },
  { shortcuts: [{ ...link, url: 'http://example.org/' }] },
  { shortcuts: [{ ...link, url: 'javascript:alert(1)' }] },
  { shortcuts: [{ ...server, url: 'https://user:password@home/' }] },
  { shortcuts: [{ ...server, service: 'unknown' }] },
  { shortcuts: [{ ...server, url: 'http://nas.example/%2F/' }] },
  { shortcuts: [{ ...repo, url: 'https://github.com/org/project?access_token=test' }] },
  { pins: ['saved:s:sonarr:made-up'] },
  { pins: ['amazon:orders:zz'] },
  { pins: ['saved:r:github:profile'] },
  { pins: ['saved:a:github:actions'] },
  { pins: ['saved:missing'] },
  { pins: ['https://example.org/'] },
  { usage: { 'spotify:plan': -1 } },
  { usage: JSON.parse('{"__proto__":9}') },
  { preferences: { ...backup.preferences, githubUsername: 'a/b' } },
  { preferences: { ...backup.preferences, amazonMarket: 'zz' } },
])('rejects invalid file values %#', (values) => {
  expect(() => parse({ ...backup, pins: [], ...values })).toThrow();
});

it('clears profile pins and scores when forgetting a username', () => {
  const patch = storagePatch(
    { ...data, usage: { 'github:profile': 1 } },
    { kind: 'profile', username: '' },
  );
  expect(patch.githubUsername).toBe('');
  expect(patch.pins).not.toContain('github:profile');
  expect(patch.usage).toEqual({});
});
