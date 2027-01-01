import { expect, it } from 'vitest';
import { compileCatalog } from '../scripts/registry';
import { categories, inCategory, popular, serviceDetails, shortcuts } from '../src/core/explore';
import { createSearch } from '../src/core/search';
import { isServerId, type Shortcut } from '../src/core/types';

const catalog = compileCatalog();
const service = (id: string) => catalog.services.find((site) => site.id === id)!;
const saved: Shortcut[] = [
  { id: 'project', kind: 'project', name: 'work', url: 'https://github.com/acme/project' },
];
for (const site of catalog.services) {
  if (isServerId(site.id))
    saved.push({
      kind: 'server',
      service: site.id,
      name: site.name,
      id: site.id,
      url: 'https://home.example/' + site.id + '/',
    });
}

it('lists every service once across categories and gives popular cards valid targets', () => {
  const groups = Object.keys(categories) as (keyof typeof categories)[];
  for (const site of catalog.services)
    expect(
      groups.filter((group) => inCategory(site, group)),
      site.id,
    ).toHaveLength(1);
  expect(new Set(popular).size).toBe(popular.length);
  for (const id of popular) expect(service(id)).toBeDefined();
});

it('matches service names and shortcut aliases before setup', () => {
  expect(shortcuts(service('youtube'), 'YT subs').map((d) => d.id)).toEqual([
    'subscriptions',
    'memberships',
  ]);
  expect(shortcuts(service('sabnzbd'), 'sab his').map((d) => d.id)).toEqual(['history']);
  expect(shortcuts(service('spotify'), 'cancel').map((d) => d.id)).toEqual(['plan']);
  expect(shortcuts(service('spotify'), 'yt')).toHaveLength(0);
});

it.each([
  ['gm dra', 'gmail:drafts'],
  ['spot lib', 'spotify:library'],
])('resolves the Explore example "%s" without an active site or saved shortcuts', (query, key) => {
  const search = createSearch(catalog, undefined, []);
  expect(search(query).results.map((result) => result.key)).toEqual([key]);
});

it.each([
  ['spotify', 'Manage Premium', 'cancel'],
  ['github', 'Actions', 'ci'],
  ['github', 'Pull requests', 'pr'],
  ['github', 'Billing', 'billing'],
  ['github', 'Notifications', 'notifications'],
  ['gmail', 'Filters', 'rules'],
  ['youtube', 'Watch history', 'history'],
  ['chrome', 'Extension shortcuts', 'shortcuts'],
])(
  'shows the preferred example for %s / %s without renaming the page',
  (id, name, shortCommand) => {
    const { rows } = serviceDetails(service(id), [], '');
    const row = rows.find(({ destination }) => destination.name === name);
    expect(row).toMatchObject({ shortCommand, command: id + ' ' + shortCommand });
  },
);

it('shows cancel consistently and distinguishes services with multiple cancellation pages', () => {
  for (const site of catalog.services) {
    const cancellations = site.destinations.filter((d) => d.aliases.includes('cancel'));
    if (cancellations.length === 1) expect(cancellations[0]?.command, site.id).toBe('cancel');
  }
  const { rows } = serviceDetails(service('google'), [], '');
  expect(
    rows.filter((row) => row.destination.aliases.includes('cancel')).map((row) => row.command),
  ).toEqual(['google one cancel', 'google play cancel']);
});

it('teaches phrases the palette resolves to the same addresses and pin keys', () => {
  const search = createSearch(catalog, undefined, saved, 'de', undefined, 'octocat');
  for (const site of catalog.services) {
    const details = serviceDetails(site, saved, 'de', undefined, undefined, 'octocat');
    for (const { command, result } of details.rows) {
      expect(result, command).toBeDefined();
      const match = search(command);
      expect.soft(match.ambiguous, command).toBe(false);
      expect.soft(match.results[0]?.key, command).toBe(result!.key);
      expect.soft(match.results[0]?.url, command).toBe(result!.url);
    }
  }
});

it('resolves short examples on their own sites, including repositories and saved servers', () => {
  for (const site of catalog.services) {
    if (site.id === 'chrome') continue;
    const url =
      site.id === 'github'
        ? 'https://github.com/acme/project'
        : site.origin === 'server'
          ? 'https://home.example/' + site.id
          : site.origin;
    const page = new URL(url + '/example');
    const lookup = createSearch(catalog, page, saved, 'de', undefined, 'octocat');
    const details = serviceDetails(site, saved, 'de', page, undefined, 'octocat');
    for (const { shortCommand, command, result } of details.rows) {
      const match = lookup(shortCommand);
      expect.soft(match.ambiguous, command).toBe(false);
      expect.soft(match.results[0]?.key, command).toBe(result?.key);
    }
  }
});

it('uses the same destination for each service alias in the demo', () => {
  const page = new URL('https://github.com/janpgu/pspsps');
  const lookup = createSearch(catalog, page, saved, 'de', undefined, 'octocat');
  for (const site of catalog.services) {
    const { aliases } = serviceDetails(site, saved, 'de', page, undefined, 'octocat');
    for (const { name, command } of aliases) {
      const match = lookup(command);
      const full = lookup(site.name + command.slice(name.length));
      expect(match.ambiguous, command).toBe(false);
      expect(match.results[0]?.service, command).toBe(site.name);
      expect(match.results[0]?.key, command).toBe(full.results[0]?.key);
    }
  }
});

it('includes the custom alias in See all without repeating existing names', () => {
  const onGithub = (alias: string) => {
    const prefs = { pins: [], usage: {}, services: [{ id: 'github', alias, hidden: false }] };
    const page = new URL('https://github.com/');
    const { context } = createSearch(catalog, page, [], '', prefs)('');
    return serviceDetails(context!, [], '', page).aliases.map(({ name }) => name);
  };
  expect(onGithub('my git')).toEqual(['gh', 'git', 'my git']);
  expect(onGithub('GH')).toEqual(['gh', 'git']);
  expect(onGithub('GitHub')).toEqual(['gh', 'git']);
});

it('keeps global GitHub shortcuts available without inventing a repository', () => {
  const github = service('github');
  const empty = serviceDetails(github, [], '');
  expect(empty.setup).toBe(true);
  expect(empty.rows[0]?.result).toBeUndefined();
  expect(empty.rows.find((row) => row.destination.id === 'notifications')?.result?.url).toBe(
    'https://github.com/notifications',
  );
  const current = serviceDetails(github, saved, '', new URL('https://github.com/org/local/issues'));
  expect(current.rows[0]).toMatchObject({
    command: 'github ci',
    result: { key: 'github:actions', url: 'https://github.com/org/local/actions' },
  });
  expect(current.rows.every(({ command }) => command.startsWith('github '))).toBe(true);
  expect(current.rows.find(({ destination }) => destination.id === 'plans')?.command).toBe(
    'github cancel',
  );
  expect(serviceDetails(github, saved, '').rows[0]?.command).toBe('work ci');
});

it('requires a choice for multiple servers and confines the inline view to the current instance by default', () => {
  const instances: Shortcut[] = [
    ...saved,
    {
      id: 'other',
      kind: 'server',
      service: 'sonarr',
      name: 'other',
      url: 'http://nas.example:8989/tv/',
    },
  ];
  const sonarr = service('sonarr');
  const pending = serviceDetails(sonarr, instances, '');
  expect(pending.options).toHaveLength(2);
  expect(pending.rows.every((row) => !row.result)).toBe(true);
  const local = serviceDetails(
    sonarr,
    instances,
    '',
    new URL('http://nas.example:8989/tv/calendar'),
  );
  expect(local.selected).toBe('other');
  expect(local.rows.find((row) => row.destination.id === 'queue')?.result).toMatchObject({
    key: 'saved:other:sonarr:queue',
    url: 'http://nas.example:8989/tv/activity/queue',
  });
  const chosen = serviceDetails(sonarr, instances, '', undefined, 'other');
  expect(chosen.rows.map((row) => row.result?.url)).toEqual(
    local.rows.map((row) => row.result?.url),
  );
  expect(chosen.rows.find((row) => row.destination.id === 'queue')?.command).toBe('other queue');
  expect(serviceDetails(sonarr, [], '').setup).toBe(true);
});

it('keeps store selection explicit, using current site before default', () => {
  const amazon = service('amazon');
  expect(serviceDetails(amazon, [], '').rows[0]?.result).toBeUndefined();
  const here = new URL('https://amazon.it/');
  expect(serviceDetails(amazon, [], 'de', here).rows[0]?.result?.key).toBe('amazon:orders:it');
  expect(serviceDetails(amazon, [], 'de', here, 'uk').rows[0]?.result?.key).toBe(
    'amazon:orders:uk',
  );
  expect(serviceDetails(amazon, [], 'de').rows[0]?.result?.key).toBe('amazon:orders:de');
});

it('matches misspellings the same way in Explore and the palette', () => {
  const query = 'yt subscirptions';
  const matches = shortcuts(service('youtube'), query);
  expect(matches.map((d) => d.id)).toEqual(['subscriptions']);
  expect(createSearch(catalog, undefined, [])(query).results[0]?.key).toBe('youtube:subscriptions');
  expect(shortcuts(service('youtube'), '???')).toEqual([]);
});
