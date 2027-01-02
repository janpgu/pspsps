import { describe, expect, it } from 'vitest';
import { compileCatalog } from '../scripts/registry';
import { createSearch } from '../src/core/search';
import { marketplaces } from '../src/core/amazon';
import { isServerId, serverIds, type ServerId, type Shortcut } from '../src/core/types';

const catalog = compileCatalog();
const repo = 'https://github.com/janpgu/kronk';
const kronk: Shortcut = { id: 'a', kind: 'project', url: repo, name: 'kronk' };
const page = new URL(repo + '/pull/43');
const search = createSearch(catalog, page, []);

describe('ranking', () => {
  it.each([
    [page.href, 'set', 'github:settings'],
    ['https://mail.google.com/mail/u/2/', 'dra', 'gmail:drafts'],
    ['https://www.youtube.com/', 'wat hi', 'youtube:history'],
    ['https://www.netflix.com/', 'wat hi', 'netflix:activity'],
    ['https://www.reddit.com/', 'mess', 'reddit:messages'],
    ['https://dash.cloudflare.com/', 'api k', 'cloudflare:api-tokens'],
  ])('breaks a tie on %s for the task prefix %s', (url, query, key) => {
    expect(createSearch(catalog, undefined, [])(query).ambiguous).toBe(true);
    const match = createSearch(catalog, new URL(url), [])(query);
    expect(match.results[0]?.key).toBe(key);
    expect(match.ambiguous).toBe(false);
  });
  it('keeps multiple local tasks, fuzzy ties and partial file creation explicit', () => {
    expect(search('new').ambiguous).toBe(true);
    expect(search('biling').ambiguous).toBe(true);
    const figma = createSearch(catalog, new URL('https://www.figma.com/'), []);
    expect(figma('new d').results[0]?.key).toBe('figma:new-design');
    expect(figma('new d').ambiguous).toBe(true);
  });
  it.each([
    ['https://github.com/', 'github:billing'],
    [page.href, 'github:billing'],
    ['https://dash.cloudflare.com/', 'cloudflare:billing'],
    ['https://open.spotify.com/album/123', 'spotify:plan'],
  ])('selects the local billing shortcut while typing on %s', (url, key) => {
    const lookup = createSearch(catalog, new URL(url), []);
    for (const query of ['bill', 'billing']) {
      const match = lookup(query);
      expect(match.ambiguous).toBe(false);
      expect(match.results[0]?.key).toBe(key);
      expect(match.results.some((item) => item.key === 'docker:billing')).toBe(true);
    }
    expect(lookup('github billing').results[0]?.key).toBe('github:billing');
    expect(lookup('github billing').ambiguous).toBe(false);
  });
  it('keeps ties explicit without a single matching task on the current site', () => {
    const elsewhere = createSearch(catalog, new URL('https://example.org/'), []);
    expect(elsewhere('billing').ambiguous).toBe(true);
    expect(elsewhere('bill').ambiguous).toBe(true);
    expect(elsewhere('gh bil').ambiguous).toBe(false);
    expect(elsewhere('gh bil').results[0]?.key).toBe('github:billing');
    const google = createSearch(catalog, new URL('https://www.google.com/'), []);
    expect(google('canc').ambiguous).toBe(true);
    expect(google('cancel').ambiguous).toBe(true);
    const saved = createSearch(catalog, page, [
      { id: 'custom', kind: 'link', name: 'billing', url: 'https://example.org/' },
    ]);
    expect(saved('bill').ambiguous).toBe(true);
    expect(saved('billing').ambiguous).toBe(true);
  });
  it.each(['bill', 'billing'])('keeps %s unselected when already on Billing', (query) => {
    const billing = new URL('https://github.com/settings/billing/summary');
    const match = createSearch(catalog, billing, [])(query);
    expect(match).toMatchObject({ alreadyHere: true, ambiguous: true });
    expect(match.results.every((item) => item.url !== billing.href)).toBe(true);
  });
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
      expect(gmail('gmail compose').results[0]?.url).toBe(
        'https://mail.google.com/mail/u/' + slot + '/#inbox?compose=new',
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
    const outside = createSearch(catalog, undefined, []);
    expect(outside('new pr')).toMatchObject({ missingProject: true, results: [] });
    expect(outside('releases')).toMatchObject({ missingProject: true, results: [] });
    expect(outside('release calendar').results[0]?.key).toBe('crunchyroll:release-calendar');
    const saved = createSearch(catalog, undefined, [kronk]);
    expect(saved('releases').ambiguous).toBe(true);
    expect(saved('kronk releases').ambiguous).toBe(false);
    expect(saved('kronk new release').results[0]?.url).toBe(repo + '/releases/new');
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

describe('task shortcuts', () => {
  it.each(['new meeting', 'upload', 'new project', 'new token'])(
    'asks which service to use for %s',
    (query) => {
      const match = createSearch(catalog, undefined, [])(query);
      expect(match.ambiguous).toBe(true);
      expect(new Set(match.results.map((row) => row.service)).size).toBeGreaterThan(1);
    },
  );

  it.each([
    ['gh new token', 'https://github.com/settings/personal-access-tokens/new'],
    ['gh new classic token', 'https://github.com/settings/tokens/new'],
    ['gh new repo', 'https://github.com/new'],
    ['gh add ssh', 'https://github.com/settings/ssh/new'],
    ['gh new gist', 'https://gist.github.com/'],
    ['gh new oauth app', 'https://github.com/settings/applications/new'],
    ['gl new project', 'https://gitlab.com/projects/new'],
    ['gl new token', 'https://gitlab.com/-/user_settings/personal_access_tokens/granular/new'],
    ['docker new repo', 'https://hub.docker.com/repository/create'],
    ['gcal new event', 'https://calendar.google.com/calendar/r/eventedit'],
    ['outlook compose', 'https://outlook.live.com/mail/0/deeplink/compose'],
    ['slack new workspace', 'https://slack.com/get-started#/createnew'],
    ['chatgpt new chat', 'https://chatgpt.com/'],
    ['claude new chat', 'https://claude.ai/new'],
    ['teams schedule meeting', 'https://teams.microsoft.com/l/meeting/new'],
    ['do new droplet', 'https://cloud.digitalocean.com/droplets/new'],
    ['linode new server', 'https://cloud.linode.com/linodes/create'],
    ['vultr deploy', 'https://my.vultr.com/deploy/'],
    ['aws new bucket', 'https://s3.console.aws.amazon.com/s3/bucket/create'],
    ['azure new vm', 'https://portal.azure.com/#create/Microsoft.VirtualMachine'],
    ['gcp new project', 'https://console.cloud.google.com/projectcreate'],
    ['proxmox new ticket', 'https://shop.proxmox.com/submitticket.php'],
    ['vercel new project', 'https://vercel.com/new'],
    ['yt upload', 'https://www.youtube.com/upload'],
    ['tiktok upload video', 'https://www.tiktok.com/tiktokstudio/upload'],
    ['ig new dm', 'https://www.instagram.com/direct/new/'],
    ['linkedin compose', 'https://www.linkedin.com/messaging/compose/'],
    ['reddit new post', 'https://www.reddit.com/submit/'],
    ['twitter new post', 'https://x.com/compose/post'],
    ['bsky compose', 'https://bsky.app/intent/compose'],
    ['facebook new group', 'https://www.facebook.com/groups/create/'],
    ['ebay sell', 'https://www.ebay.com/sl/sell'],
    ['dropbox transfer', 'https://www.dropbox.com/transfer'],
  ])('opens %s without prefilled account details', (query, url) => {
    const match = search(query);
    expect(match.ambiguous).toBe(false);
    expect(match.results[0]?.url).toBe(url);
  });

  it.each([
    ['docs new', 'https://docs.google.com/document/create'],
    ['sheets new', 'https://docs.google.com/spreadsheets/create'],
    ['slides new', 'https://docs.google.com/presentation/create'],
    ['forms new', 'https://docs.google.com/forms/create'],
    ['drawings new', 'https://docs.google.com/drawings/create'],
    ['figma new', 'https://www.figma.com/new'],
    ['figjam new', 'https://www.figma.com/jam'],
    ['notion new', 'https://www.notion.so/new'],
  ])('requires an explicit choice until the full command %s is typed', (query, url) => {
    const partial = search(query.slice(0, -1));
    expect(partial.ambiguous).toBe(true);
    expect(partial.results.some((item) => item.url === url)).toBe(true);
    const full = search(query);
    expect(full.ambiguous).toBe(false);
    expect(full.results[0]).toMatchObject({ url, detail: expect.stringContaining('Creates') });
  });
});

describe('registry', () => {
  it.each([
    ['prs', repo + '/pulls'],
    ['github issues', repo + '/issues'],
    ['teams', 'https://teams.microsoft.com/'],
    ['slack teams', 'https://slack.com/get-started#/find'],
    ['claude usage', 'https://claude.ai/settings/usage'],
    ['claude cancel', 'https://claude.ai/settings/billing'],
    ['chatgpt images', 'https://chatgpt.com/images/'],
    ['gpt settings', 'https://chatgpt.com/#settings'],
    ['teams join', 'https://www.microsoft.com/en-us/microsoft-teams/join-a-meeting'],
    ['microsoft teams admin', 'https://admin.teams.microsoft.com/'],
    ['figma files', 'https://www.figma.com/files'],
    ['figma templates', 'https://www.figma.com/templates/'],
    ['gmail forwarding', 'https://mail.google.com/mail/u/0/#settings/fwdandpop'],
    ['spotify cancel', 'https://www.spotify.com/account/subscription/manage/'],
    ['cancel youtube premium', 'https://www.youtube.com/paid_memberships'],
    ['netflix cancel', 'https://www.netflix.com/cancelplan'],
    ['disney plus cancel', 'https://www.disneyplus.com/account'],
    ['twitter cancel', 'https://x.com/i/premium'],
    ['x bookmarks', 'https://x.com/i/bookmarks'],
    ['linkedin cancel', 'https://www.linkedin.com/premium/manage/'],
    ['google one cancel', 'https://one.google.com/settings'],
    ['google play cancel', 'https://play.google.com/store/account/subscriptions'],
    ['google passwords', 'https://passwords.google.com/'],
    ['ha cancel', 'https://account.nabucasa.com/'],
    ['proxmox cancel', 'https://shop.proxmox.com/clientarea.php?action=services'],
    ['portainer cancel', 'https://www.portainer.io/contact'],
    ['github cancel', 'https://github.com/settings/billing/licensing'],
    ['reddit cancel', 'https://www.reddit.com/settings/account'],
    ['discord cancel', 'https://discord.com/settings/subscriptions'],
    ['galaxus returns', 'https://www.galaxus.ch/en/after-sales/return-cases/register'],
    ['digitec orders', 'https://www.digitec.ch/en/order'],
    ['brack returns', 'https://www.brack.ch/auftrag-anlegen'],
  ])('opens %s', (query, url) => {
    const matches = search(query);
    expect(matches.results[0]?.url).toBe(url);
    expect(matches.ambiguous).toBe(false);
  });
  it('uses the local cancel alias but requires a choice for generic and Google cancellation', () => {
    expect(createSearch(catalog, undefined, [])('cancel').ambiguous).toBe(true);
    expect(search('cancel').ambiguous).toBe(false);
    expect(search('cancel').results[0]?.key).toBe('github:plans');
    expect(search('google cancel').ambiguous).toBe(true);
  });
  it('omits the current page and never substitutes another match on Enter', () => {
    const active = createSearch(catalog, new URL(repo + '/actions/'), []);
    expect(active('').results[0]?.url).toBe(repo + '/releases');
    expect(active('ci')).toMatchObject({ alreadyHere: true, results: [] });
    const spotify = createSearch(catalog, new URL('https://open.spotify.com/album/123'), []);
    expect(spotify('').results[0]?.service).toBe('Spotify');
  });
});

describe('service names', () => {
  const sab: Shortcut = {
    kind: 'server',
    service: 'sabnzbd',
    id: 'media',
    name: 'Downloads box',
    url: 'http://nas.example:8080/media/sabnzbd/',
  };
  const lookup = createSearch(catalog, undefined, [sab], 'de');

  it.each([
    ['ama', 'https://www.amazon.de/'],
    ['amazon.it', 'https://www.amazon.it/'],
    ['ama ord', 'https://www.amazon.de/gp/your-account/order-history'],
    ['sab', sab.url],
    ['downloads box', sab.url],
    ['sab his', sab.url + '#history-tab'],
    ['git', 'https://github.com/'],
    ['yt', 'https://www.youtube.com/'],
    ['twitter', 'https://x.com/'],
    ['google', 'https://www.google.com/'],
  ])('selects the best result for %s', (query, url) => {
    const match = lookup(query);
    expect(match.results[0]?.url).toBe(url);
    expect(match.ambiguous).toBe(false);
  });

  it('keeps subpages available below the start page', () => {
    expect(
      lookup('sab')
        .results.slice(0, 3)
        .map((row) => row.url),
    ).toEqual([sab.url, sab.url + '#queue-tab', sab.url + '#history-tab']);
  });

  it('uses the active marketplace or mailbox when available', () => {
    const italy = createSearch(catalog, new URL('https://www.amazon.it/dp/123'), [], 'de');
    expect(italy('ama').results[0]?.url).toBe('https://www.amazon.it/');
    const gmail = createSearch(catalog, new URL('https://mail.google.com/mail/u/3/#starred'), []);
    expect(gmail('gmail').results[0]?.url).toBe('https://mail.google.com/mail/u/3/');
  });

  it('keeps the country picker for an unresolved store', () => {
    const match = search('ama');
    expect(match.ambiguous).toBe(true);
    expect(match.chooseMarket).toBe(true);
    expect(match.results.map((row) => row.url)).toEqual(
      marketplaces.map((store) => 'https://www.' + store.domain + '/'),
    );
  });

  it('does not silently choose between servers or bypass setup', () => {
    expect(search('sab').server?.id).toBe('sabnzbd');
    const second = { ...sab, id: 'backup', name: 'Backup', url: 'https://backup.example/' };
    const both = createSearch(catalog, undefined, [sab, second]);
    expect(both('sab').ambiguous).toBe(true);
    expect(both('backup').results[0]?.url).toBe(second.url);
    expect(both('backup').ambiguous).toBe(false);
  });

  it('ranks private shortcuts by the same word prefixes as services', () => {
    const links: Shortcut[] = ['Team board archive', 'Team board'].map((name, i) => ({
      id: String(i),
      name,
      kind: 'link',
      url: 'https://example.org/' + i,
    }));
    const custom = createSearch(catalog, undefined, links);
    expect(custom('te bo').results[0]?.title).toBe('Team board');
    expect(custom('te bo').ambiguous).toBe(false);
    expect(custom('te bo ar').results[0]?.title).toBe('Team board archive');
  });

  it('respects exact shortcuts and flags exact collisions', () => {
    const link: Shortcut = { id: 'custom', kind: 'link', name: 'ama', url: 'https://example.org/' };
    const custom = createSearch(
      catalog,
      undefined,
      [link, { ...link, id: 'other', name: 'sab' }, sab],
      'de',
    );
    expect(custom('ama').results[0]?.url).toBe(link.url);
    expect(custom('ama').ambiguous).toBe(false);
    expect(custom('sab').ambiguous).toBe(true);
  });
});

describe('Amazon', () => {
  it('requires an explicit choice without a known marketplace', () => {
    const options = search('amazon orders');
    expect(options.ambiguous).toBe(true);
    expect(options.results.map((item) => item.detail)).toEqual(
      marketplaces.map((store) => store.name),
    );
    const fake = createSearch(catalog, new URL('https://www.amazon.de.example.com/'), []);
    expect(fake('amazon orders').chooseMarket).toBe(true);
  });
  it.each(marketplaces)(
    'recognizes $domain without deriving a host from user text',
    ({ domain }) => {
      const match = search(domain + ' orders');
      expect(match.results[0]?.url).toBe(
        'https://www.' + domain + '/gp/your-account/order-history',
      );
      expect(match.ambiguous).toBe(false);
    },
  );
  it('uses the requested country before the current store and local preference', () => {
    const amazon = createSearch(catalog, new URL('https://www.amazon.it/dp/123'), [], 'de');
    for (const [query, suffix] of [
      ['amazon orders', 'it'],
      ['amazon uk orders', 'co.uk'],
      ['amazon.de orders', 'de'],
      ['amazon orders france', 'fr'],
      ['amazon.com.au orders', 'com.au'],
    ] as const) {
      const matches = amazon(query);
      expect(matches.results[0]?.url).toBe(
        'https://www.amazon.' + suffix + '/gp/your-account/order-history',
      );
      expect(matches.ambiguous).toBe(false);
    }
    const saved = createSearch(catalog, undefined, [], 'de');
    expect(saved('amazon cancel').results[0]?.url).toBe('https://www.amazon.de/gp/primecentral');
  });
});

describe('private servers', () => {
  const examples: [ServerId, string, string][] = [
    ['jira', 'jira issues', 'issues/'],
    ['sonarr', 'sonarr queue', 'activity/queue'],
    ['radarr', 'radarr calendar', 'calendar'],
    ['prowlarr', 'prowlarr search', 'search'],
    ['seerr', 'seerr requests', 'requests'],
    ['jellyfin', 'jellyfin users', 'web/index.html#/dashboard/users'],
    ['sabnzbd', 'sab history', '#history-tab'],
    ['homeassistant', 'ha automations', 'config/automation'],
    ['nginx', 'nginx certs', 'certificates'],
    ['proxmox', 'proxmox backups', '#v1:0:18:4:::::::21'],
    ['portainer', 'portainer environments', '#!/endpoints'],
    ['calibre', 'calibre web authors', 'author'],
    ['grafana', 'grafana new dashboard', 'dashboard/new'],
    ['uptimekuma', 'kuma add monitor', 'add'],
    ['immich', 'immich add user', 'admin/users/new'],
    ['lidarr', 'lidarr new artist', 'add/search'],
  ];
  const saved: Shortcut[] = examples.map(([service]) => ({
    id: service,
    name: service,
    kind: 'server',
    service,
    url: 'http://nas:8080/' + service + '/',
  }));
  const configured = createSearch(catalog, undefined, saved);
  it.each([
    ['ha new automation', 'homeassistant/config/automation/edit/new'],
    ['jellyfin add user', 'jellyfin/web/index.html#/dashboard/users/add'],
    ['portainer new token', 'portainer/#!/account/tokens/new'],
    ['calibre add shelf', 'calibre/shelf/create'],
    ['sonarr import', 'sonarr/add/import'],
    ['radarr import', 'radarr/add/import'],
    ['prowlarr add notification', 'prowlarr/settings/connect'],
    ['sab add feed', 'sabnzbd/config/rss/'],
  ])('uses the saved server for %s', (query, path) => {
    const matches = configured(query);
    expect(matches.ambiguous).toBe(false);
    expect(matches.results[0]?.url).toBe('http://nas:8080/' + path);
  });
  it.each(examples)('offers setup and preserves the %s prefix', (id, query, path) => {
    expect(search(query).server?.id).toBe(id);
    const matches = configured(query);
    expect(matches.results[0]?.url).toBe('http://nas:8080/' + id + '/' + path);
    expect(matches.ambiguous).toBe(false);
  });
  it('keeps instances separate and allows a custom name', () => {
    const tv: Shortcut = {
      id: 'other',
      name: 'TV',
      kind: 'server',
      service: 'sonarr',
      url: 'https://example.org/',
    };
    const lookup = createSearch(catalog, undefined, [...saved, tv]);
    expect(lookup('sonarr queue').ambiguous).toBe(true);
    expect(lookup('tv queue').results[0]?.url).toBe(tv.url + 'activity/queue');
    expect(lookup('').results.every((row) => !row.private)).toBe(true);
    const local = createSearch(catalog, new URL(tv.url), [...saved, tv]);
    expect(local('queue').ambiguous).toBe(false);
    expect(local('queue').results[0]?.url).toBe(tv.url + 'activity/queue');
    expect(local('que').ambiguous).toBe(false);
    expect(local('sonarr que').ambiguous).toBe(true);
    expect(local('sonarr queue').ambiguous).toBe(true);
  });
});

it('finds every destination by service and title or alias', () => {
  const saved: Shortcut[] = serverIds.map((service) => ({
    id: service,
    name: service,
    kind: 'server',
    service,
    url: 'https://nas.example/' + service + '/',
  }));
  const lookup = createSearch(catalog, page, saved, 'de', undefined, 'octocat');
  for (const service of catalog.services) {
    for (const destination of service.destinations) {
      for (const term of [destination.name, ...destination.aliases]) {
        const query = service.name + ' ' + term;
        const result = lookup(query);
        // Both Google subscription pages and the two meanings of npm are intentional.
        if (query === 'Google cancel' || query === 'npm settings') {
          expect(result.ambiguous, query).toBe(true);
          expect(
            result.results.some(
              (row) => row.title === destination.name && row.service === service.name,
            ),
            query,
          ).toBe(true);
          continue;
        }
        expect(result.results[0]?.title, query).toBe(destination.name);
        expect(result.results[0]?.service, query).toBe(service.name);
        expect(result.ambiguous, query).toBe(false);
      }
    }
  }
});

it.each(['portainer', 'proxmox', 'home assistant'])(
  'offers setup for %s before unrelated billing pages',
  (query) => {
    const match = search(query);
    expect(match.server).toBeDefined();
    expect(match.results).toHaveLength(0);
  },
);

it.each(['gh profile', 'github profile', 'gh me', 'my github profile'])(
  'resolves %s to the saved handle, independent of the current owner',
  (query) => {
    const missing = createSearch(catalog, page, [])(query);
    expect(missing.missingProfile).toBe(true);
    expect(missing.results).toEqual([]);
    const search = createSearch(catalog, page, [], undefined, undefined, 'octocat');
    expect(search(query).results[0]).toMatchObject({
      key: 'github:profile',
      url: 'https://github.com/octocat',
      private: true,
    });
    expect(search(query).ambiguous).toBe(false);
  },
);

describe('expanded registry', () => {
  it.each([
    ['do droplets', 'https://cloud.digitalocean.com/droplets'],
    ['digital ocean api keys', 'https://cloud.digitalocean.com/account/api/tokens'],
    ['hetzner cloud', 'https://console.hetzner.com/'],
    ['hetzner cloud projects', 'https://console.hetzner.com/projects'],
    ['ovh projects', 'https://manager.eu.ovhcloud.com/public-cloud/'],
    ['ovh cancel', 'https://manager.eu.ovhcloud.com/#/dedicated/billing/autorenew'],
    ['netcup scp', 'https://www.servercontrolpanel.de/scp-ui/'],
    ['netflix history', 'https://www.netflix.com/settings/viewed'],
    ['crunchyroll simulcast calendar', 'https://www.crunchyroll.com/releasecalendar'],
    ['notion integrations', 'https://app.notion.com/developers/connections'],
    ['nabu casa docs', 'https://support.nabucasa.com/hc/en-us/categories/24734619902749'],
    ['hetzner invoices', 'https://accounts.hetzner.com/invoice'],
    ['hetzner robot', 'https://robot.hetzner.com/'],
    ['aruba hosting', 'https://customerarea.aruba.it/start/login'],
    ['aruba pec', 'https://webmail.pec.it/'],
    ['cf workers', 'https://dash.cloudflare.com/?to=/:account/workers-and-pages'],
    ['aws s3', 'https://s3.console.aws.amazon.com/s3/home'],
    ['gcp billing', 'https://console.cloud.google.com/billing'],
    ['azure vm', 'https://portal.azure.com/#browse/Microsoft.Compute/VirtualMachines'],
    ['tailscale machines', 'https://login.tailscale.com/admin/machines'],
    ['drive shared', 'https://drive.google.com/drive/shared-with-me'],
    ['prime video cancel', 'https://www.primevideo.com/settings'],
    ['steam cancel', 'https://store.steampowered.com/account/subscriptions/'],
    ['gh repos', 'https://github.com/settings/repositories'],
    ['gh stars', 'https://github.com/stars'],
    ['gh ssh', 'https://github.com/settings/keys'],
    ['gh tokens', 'https://github.com/settings/personal-access-tokens'],
    ['gh orgs', 'https://github.com/settings/organizations'],
    ['gl issues', 'https://gitlab.com/dashboard/issues'],
  ])('resolves %s directly from another service', (query, url) => {
    const found = search(query);
    expect(found.ambiguous).toBe(false);
    expect(found.results[0]?.url).toBe(url);
  });

  it.each([
    ['issues', 'issues'],
    ['secrets', 'settings/secrets/actions'],
    ['webhooks', 'settings/hooks'],
    ['deployments', 'deployments'],
    ['dependabot', 'security/dependabot'],
    ['discussions', 'discussions'],
    ['wiki', 'wiki'],
    ['pages', 'settings/pages'],
    ['tags', 'tags'],
    ['new issue', 'issues/new'],
    ['new pr', 'compare'],
    ['new release', 'releases/new'],
    ['add secret', 'settings/secrets/actions/new'],
    ['new deploy key', 'settings/keys/new'],
    ['add webhook', 'settings/hooks/new'],
  ])('scopes %s to the current or explicitly named repository', (query, path) => {
    const current = search(query);
    expect(current.ambiguous).toBe(false);
    expect(current.results[0]?.url).toBe(repo + '/' + path);
    const saved = createSearch(catalog, new URL('https://github.com/example/other'), [kronk]);
    const match = saved('kronk ' + query);
    expect(match.ambiguous).toBe(false);
    expect(match.results[0]?.url).toBe(repo + '/' + path);
  });

  it('opens each public service by name with a configured marketplace', () => {
    const lookup = createSearch(catalog, undefined, [], 'de');
    for (const service of catalog.services.filter((s) => s.origin !== 'server')) {
      const match = lookup(service.name);
      expect(match.ambiguous, service.id).toBe(false);
      expect(match.results[0]?.service, service.id).toBe(service.name);
      expect(match.results[0]?.title, service.id).toBe('Start page');
    }
  });

  it('keeps the existing npm server alias and asks before choosing between its two meanings', () => {
    const manager: Shortcut = {
      id: 'npm',
      name: 'Proxy',
      service: 'nginx',
      kind: 'server',
      url: 'https://example.org/proxy/',
    };
    const both = createSearch(catalog, undefined, [manager]);
    expect(both('npm').ambiguous).toBe(true);
    expect(both('npm hosts').results[0]?.url).toBe(manager.url + 'nginx/proxy');
    expect(both('npmjs').results[0]?.url).toBe('https://www.npmjs.com/');
  });

  it('keeps repository commands ambiguous when they also name private links', () => {
    const lookup = createSearch(catalog, page, [
      { id: 'custom', kind: 'link', name: 'issues', url: 'https://example.org/issues' },
    ]);
    expect(lookup('issues').ambiguous).toBe(true);
  });

  it('prefers exact server commands to partial matches for public subscriptions', () => {
    expect(search('ha home')).toMatchObject({ server: { id: 'homeassistant' }, results: [] });
    expect(search('home assistant home').server?.id).toBe('homeassistant');
    expect(search('ha cancel').results[0]?.key).toBe('nabucasa:subscription');
    expect(search('npm settings').results[0]?.key).toBe('npm:account');
    const custom = createSearch(catalog, undefined, [
      { kind: 'link', id: 'home', name: 'ha home', url: 'https://example.org/' },
    ]);
    expect(custom('ha home').results[0]?.key).toBe('saved:home');
  });

  it('offers setup for every server and keeps path prefixes for every shortcut', () => {
    for (const service of catalog.services.filter((s) => s.origin === 'server')) {
      if (!isServerId(service.id)) throw new Error(service.id);
      const base = 'http://home.example:8888/apps/' + service.id + '/';
      const instance: Shortcut = {
        id: 'home',
        name: 'House',
        kind: 'server',
        service: service.id,
        url: base,
      };
      const configured = createSearch(catalog, undefined, [instance]);
      for (const d of service.destinations) {
        const query = service.name + ' ' + d.name;
        expect(search(query).server?.id, query).toBe(service.id);
        expect(configured(query).results[0]?.url, query).toBe(base + d.path.slice(1));
      }
    }
  });
});
