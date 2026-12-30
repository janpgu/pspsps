import { expect, it } from 'vitest';
import { compileCatalog } from '../scripts/registry';
import { chromeService, isChromePage } from '../src/core/chrome';
import { createSearch } from '../src/core/search';
import { validateShortcut } from '../src/core/urls';

const search = createSearch(compileCatalog(), undefined, []);

it.each([
  ['chrome', 'chrome://settings/'],
  ['chrome settings', 'chrome://settings/'],
  ['chrome extensions', 'chrome://extensions/'],
  ['chrome history', 'chrome://history/'],
  ['chrome passwords', 'chrome://password-manager/passwords'],
  ['browser shortcuts', 'chrome://extensions/shortcuts'],
])('resolves %s to a fixed Chrome page', (query, url) => {
  const match = search(query);
  expect(match.ambiguous).toBe(false);
  expect(match.results[0]?.url).toBe(url);
  expect(isChromePage(match.results[0]!.key, url)).toBe(true);
});

it('only accepts the exact built-in ID and Chrome address together', () => {
  for (const { id, path } of chromeService.destinations) {
    expect(isChromePage('chrome:' + id, path)).toBe(true);
    expect(isChromePage('saved:example', path)).toBe(false);
    expect(isChromePage('chrome:' + id, path + '?q=private')).toBe(false);
    expect(() => validateShortcut({ id, name: id, kind: 'link', url: path })).toThrow();
  }
  expect(isChromePage('chrome:settings', 'chrome://restart/')).toBe(false);
});
