import { expect, it } from 'vitest';
import { readSettings, storagePatch } from '../src/storage';

const link = { id: 'a', kind: 'link', name: 'Letters', url: 'https://example.org/' };

it('reads legacy shortcuts independently and never mutates unavailable records', () => {
  const data = {
    'shortcut:a': link,
    'shortcut:b': null,
    'shortcut:c': { ...link, id: 'b' },
    'shortcut:d': { ...link, id: 'd', url: 'http://example.org/' },
    'shortcut:e': { ...link, id: 'e', kind: 'server', service: 'retired' },
    'shortcut:f': { ...link, id: 'f', url: 5 },
    'shortcut:g': { ...link, id: 'g', name: [] },
    usage: null,
    amazonMarket: 'it',
  };
  const original = structuredClone(data);
  expect(readSettings(data, false)).toMatchObject({
    saved: [link],
    unavailable: 6,
    defaultMarket: 'it',
    prefs: { usage: null },
  });
  expect(data).toEqual(original);
});

it('stale resets and visits cannot enable learning', () => {
  const data = { usage: null, pins: ['github'] };
  expect(storagePatch(data, { kind: 'reset' })).toEqual({});
  expect(storagePatch(data, { kind: 'use', key: 'github' })).toEqual({});
  expect(storagePatch(data, { kind: 'learn', enabled: true })).toEqual({ usage: {} });
  expect(readSettings({ usage: { gmail: 1 } }, true).prefs.usage).toBeNull();
});

it('applies pin intents idempotently and removes only the deleted shortcut’s records', () => {
  const pin = { kind: 'pin', key: 'github', pinned: true } as const;
  const data = {
    pins: ['saved:a', 'saved:aa', 'saved:a:github:actions', 'github'],
    usage: { 'saved:a': 2, 'saved:aa': 3, 'saved:a:github:actions': 5 },
  };
  expect(storagePatch(data, pin)).toEqual({ pins: data.pins });
  expect(storagePatch(data, { kind: 'remove', id: 'a' })).toEqual({
    pins: ['saved:aa', 'github'],
    usage: { 'saved:aa': 3 },
  });
});
