import type { Service } from './types';

// Internal pages are complete addresses. Never build one from a query or a saved URL.
const pages: [id: string, name: string, path: string, aliases: string[], command?: string][] = [
  ['settings', 'Settings', 'chrome://settings/', ['preferences']],
  ['extensions', 'Extensions', 'chrome://extensions/', ['addons', 'manage extensions']],
  [
    'shortcuts',
    'Extension shortcuts',
    'chrome://extensions/shortcuts',
    ['shortcuts', 'keyboard shortcuts'],
    'shortcuts',
  ],
  ['history', 'History', 'chrome://history/', ['browsing history']],
  ['downloads', 'Downloads', 'chrome://downloads/', []],
  ['bookmarks', 'Bookmarks', 'chrome://bookmarks/', ['bookmark manager']],
  [
    'passwords',
    'Password Manager',
    'chrome://password-manager/passwords',
    ['passwords'],
    'passwords',
  ],
  ['privacy', 'Privacy and security', 'chrome://settings/privacy', ['privacy'], 'privacy'],
  [
    'permissions',
    'Site settings',
    'chrome://settings/content',
    ['permissions', 'site permissions'],
    'permissions',
  ],
  ['appearance', 'Appearance', 'chrome://settings/appearance', ['themes']],
  ['search', 'Search engine', 'chrome://settings/search', ['default search']],
  ['languages', 'Languages', 'chrome://settings/languages', ['language']],
  ['startup', 'On startup', 'chrome://settings/onStartup', ['startup'], 'startup'],
  ['performance', 'Performance', 'chrome://settings/performance', ['memory saver']],
  ['about', 'About Chrome', 'chrome://settings/help', ['version', 'updates'], 'version'],
];

export const chromeService: Service = {
  id: 'chrome',
  name: 'Chrome',
  aliases: ['browser', 'google chrome'],
  origin: 'chrome://settings/',
  destinations: pages.map(([id, name, path, aliases, command]) => ({
    id,
    name,
    path,
    aliases,
    command,
  })),
};

export function isChromePage(key: string, url: string) {
  if (key === 'chrome') return url === chromeService.origin;
  return pages.some(([id, , address]) => key === 'chrome:' + id && address === url);
}
