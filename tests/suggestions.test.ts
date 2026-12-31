import { describe, expect, it } from 'vitest';
import { compileCatalog } from '../scripts/registry';
import { createSearch } from '../src/core/search';
import { preferences, recordUse, type Preferences } from '../src/core/suggestions';
import type { Shortcut } from '../src/core/types';

const catalog = compileCatalog();
const saved: Shortcut[] = [
  { id: 'a', name: 'work', kind: 'project', url: 'https://github.com/acme/private' },
  { id: 'b', name: 'archive', kind: 'link', url: 'https://private.example/reports' },
  { id: 'c', name: 'media', kind: 'server', service: 'sabnzbd', url: 'http://nas.example/media/' },
  { id: 'd', name: 'backup', kind: 'server', service: 'sabnzbd', url: 'https://second.example/' },
];
function lookup(prefs: Partial<Preferences> = {}, url?: string, market?: string) {
  return createSearch(catalog, url ? new URL(url) : undefined, saved, market, preferences(prefs));
}
function key(query: string) {
  const match = lookup({}, 'https://github.com/acme/project')(query);
  expect(match.ambiguous).toBe(false);
  return match.results[0]!.key;
}

describe('suggestions', () => {
  it('only suggests immediate file creation when pinned', () => {
    const sheet = key('sheets new');
    const usage = { [sheet]: 10 };
    for (const url of [undefined, 'https://docs.google.com/spreadsheets/']) {
      expect(lookup({ usage }, url)('').results.some((row) => row.key === sheet)).toBe(false);
      expect(lookup({ usage, pins: [sheet] }, url)('').results[0]?.key).toBe(sheet);
    }
  });

  it('orders pins, current-site pages and frequent destinations before defaults', () => {
    const pin = key('spotify');
    const frequent = key('linkedin messages');
    const local = key('gmail spam');
    const prefs = { pins: [pin], usage: { [frequent]: 8, [local]: 2 } };
    const { results } = lookup(prefs, 'https://mail.google.com/mail/u/2/#inbox')('');
    expect(results).toHaveLength(7);
    expect(results[0]?.key).toBe(pin);
    expect(results[1]?.url).toBe('https://mail.google.com/mail/u/2/#spam');
    expect(results.slice(1, 5).every((row) => row.service === 'Gmail')).toBe(true);
    expect(results[5]?.key).toBe(frequent);
    expect(new Set(results.map((row) => row.url)).size).toBe(7);
  });

  it('learns repeat choices, fades old ones and leaves no timeline', () => {
    const choice = key('netflix activity');
    let usage = recordUse({}, choice);
    expect(lookup({ usage })('').results[0]?.key).not.toBe(choice);
    usage = recordUse(usage, choice);
    expect(lookup({ usage })('').results[0]?.key).toBe(choice);
    const next = key('youtube likes');
    for (let i = 0; i < 80; i++) usage = recordUse(usage, next);
    expect(Object.keys(usage)).toEqual([next]);
    expect(lookup({ usage })('').results[0]?.key).toBe(next);
  });

  it('re-resolves GitHub pins on each repository and never saves its name', () => {
    const pins = [key('ci')];
    expect(pins[0]).not.toContain('acme');
    expect(lookup({ pins }, 'https://github.com/other/example/issues')('').results[0]?.url).toBe(
      'https://github.com/other/example/actions',
    );
    expect(lookup({ pins })('').results.some((row) => row.key === pins[0])).toBe(false);
  });

  it('keeps explicit project, link and server pins distinct, hiding private shortcuts otherwise', () => {
    const pins = ['work releases', 'archive', 'backup history', 'media history'].map(key);
    const usage = Object.fromEntries(pins.map((id) => [id, 10]));
    expect(lookup({ usage })('').results.every((row) => !row.private)).toBe(true);
    expect(
      lookup({ pins, usage })('')
        .results.slice(0, 4)
        .map((row) => row.url),
    ).toEqual([
      'https://github.com/acme/private/releases',
      'https://private.example/reports',
      'https://second.example/#history-tab',
      'http://nas.example/media/#history-tab',
    ]);
    expect(JSON.stringify({ pins, usage })).not.toMatch(/acme|example|https?:|archive/);
  });

  it('keeps an explicitly pinned Amazon store and excludes the active page', () => {
    const pins = [key('amazon de orders')];
    const url = 'https://www.amazon.de/gp/your-account/order-history';
    expect(lookup({ pins })('').results[0]?.url).toBe(url);
    const inItaly = lookup({ pins }, 'https://www.amazon.it/cart');
    expect(inItaly('').results[0]?.url).toBe(url);
    expect(inItaly('amazon orders').results[0]?.url).toContain('amazon.it/');
    expect(lookup({ pins }, url)('').results.some((row) => row.url === url)).toBe(false);
  });

  it('leaves typed queries, ties and unresolved stores unchanged', () => {
    const pins = [key('youtube cancel'), key('amazon it orders'), key('backup history')];
    const custom = lookup({ pins, usage: { [key('gmail spam')]: 20 } });
    const fresh = lookup();
    for (const query of ['cancel', 'ama', 'sab history', 'spam', 'gmail', 'ci', '???']) {
      expect(custom(query)).toEqual(fresh(query));
    }
  });

  it('ignores stale pins and invalid counts, including settings from older installs', () => {
    expect(preferences({})).toEqual({ pins: [], usage: {} });
    expect(preferences({ pins: ['a', null, 'a'], usage: { a: 1, b: NaN, c: 'oops' } })).toEqual({
      pins: ['a'],
      usage: { a: 1 },
    });
    expect(lookup({ pins: ['missing'], usage: null })('')).toEqual(lookup()(''));
  });
});
