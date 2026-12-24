import { describe, expect, it } from 'vitest';
import { compileCatalog } from '../scripts/registry';
import { createSearch } from '../src/core/search';
import type { Shortcut } from '../src/core/types';

const catalog = compileCatalog();
const repo = 'https://github.com/janpgu/kronk';
const kronk: Shortcut = { id: 'a', kind: 'project', url: repo, name: 'kronk' };
const page = new URL(repo + '/pull/43');
const search = createSearch(catalog, page, []);

describe('ranking', () => {
  const examples: [string, string[]][] = [
    [
      repo + '/actions',
      [
        'ci',
        'actions',
        'github actions',
        'workflows',
        'builds',
        'actios',
        'continuous integration',
      ],
    ],
    [
      repo + '/releases',
      ['releases', 'release', 'downloads', 'versions', 'releaess', 'github releases'],
    ],
    [
      'https://mail.google.com/mail/u/0/#settings/filters',
      [
        'GMAIL RULES',
        'gmail   filters',
        'rules',
        'blocked senders',
        'email rules',
        'gmial filters',
      ],
    ],
    [
      'https://mail.google.com/mail/u/0/#starred',
      ['starred', 'favorites', 'gmail favourites', 'starred emails', 'gm star'],
    ],
    [
      'https://www.youtube.com/feed/history/comment_history',
      [
        'my youtube comments',
        'comments',
        'comment history',
        'youtube comments',
        'my comments',
        'youtube commnets',
      ],
    ],
    [
      'https://www.youtube.com/playlist?list=WL',
      ['watch later', 'youtube saved', 'youtube watch later', 'saved videos', 'queue'],
    ],
    [
      'https://www.spotify.com/account/recover-playlists/',
      [
        'restore playlist',
        'spotify restore playlist',
        'deleted playlists',
        'spotify recover playlists',
        'recover',
        'playlist recovery',
      ],
    ],
  ];
  for (const [url, queries] of examples) {
    it.each(queries)('resolves %s', (query) => {
      const match = search(query);
      expect(match.results[0]?.url).toBe(url);
      expect(match.ambiguous).toBe(false);
    });
  }
  it('orders contextual suggestions first without exposing private names', () => {
    const match = createSearch(catalog, page, [kronk])('');
    expect(match.results[0]?.service).toBe('GitHub');
    expect(match.results).toHaveLength(7);
    expect(match.results.every((item) => !item.private)).toBe(true);
  });
  it('does not open a random page for punctuation', () => {
    expect(search('???').results).toEqual([]);
  });
  it('uses the mailbox slot only on the exact Gmail origin', () => {
    for (const [origin, slot] of [
      ['mail.google.com', '3'],
      ['mail.google.com.example', '0'],
    ]) {
      const gmail = createSearch(catalog, new URL('https://' + origin + '/mail/u/3/#inbox'), []);
      expect(gmail('gmail rules').results[0]?.url).toBe(
        'https://mail.google.com/mail/u/' + slot + '/#settings/filters',
      );
    }
  });
  it('resolves a saved project before the current repository', () => {
    const other = createSearch(catalog, new URL('https://github.com/owner/other/tree/main'), [
      kronk,
    ]);
    expect(other('ci').results[0]?.url).toBe('https://github.com/owner/other/actions');
    expect(other('kronk ci').results[0]?.url).toBe(repo + '/actions');
    expect(other('kronk').results[0]?.url).toBe(repo);
  });
  it('requests a project outside a repository', () => {
    expect(createSearch(catalog, undefined, [])('releases').missingProject).toBe(true);
    const saved = createSearch(catalog, undefined, [kronk]);
    expect(saved('releases').ambiguous).toBe(true);
    expect(saved('kronk releases').ambiguous).toBe(false);
  });
  it('requires a choice for projects sharing an alias', () => {
    const duplicate = { ...kronk, id: 'b', url: 'https://github.com/fork/kronk' };
    const matches = createSearch(catalog, undefined, [kronk, duplicate])('kronk releases');
    expect(matches.ambiguous).toBe(true);
    expect(matches.results.map((r) => r.url)).toEqual([
      repo + '/releases',
      duplicate.url + '/releases',
    ]);
  });
  it('does not silently shadow built-ins', () => {
    const link: Shortcut = {
      id: 'c',
      name: 'gmail rules',
      kind: 'link',
      url: 'https://example.com/',
    };
    const matches = createSearch(catalog, undefined, [link])('gmail rules');
    expect(matches.results).toHaveLength(2);
    expect(matches.ambiguous).toBe(true);
  });
});
