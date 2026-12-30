import { it, expect } from 'vitest';
import {
  navigationUrl,
  currentPage,
  privateUrl,
  repository,
  validateShortcut,
} from '../src/core/urls';

it.each([
  'settings/profile',
  'orgs/test',
  'organizations/a',
  'features/actions',
  'marketplace/actions',
  'search/code',
  'sponsors/a',
  'users/a',
  'login',
  'a/%2Fpath',
  'org/bad%20name',
])('rejects non-repository route %s', (path) => {
  expect(repository(new URL('https://github.com/' + path))).toBeUndefined();
});
it.each([
  '',
  '/tree/main',
  '/issues/12',
  '/pull/12',
  '/blob/main/README.md',
  '/actions/runs/10',
  '?ref=hello#readme',
])('extracts repository from %s', (suffix) => {
  expect(repository(new URL('https://github.com/one-org/repo.js' + suffix))).toBe(
    'one-org/repo.js',
  );
});
it.each([
  'https://github.com.example/a/b',
  'https://github.com:8443/a/b',
  'http://github.com/a/b',
  'https://user@github.com/a/b',
])('checks the exact repository origin %s', (url) => {
  expect(repository(new URL(url))).toBeUndefined();
});
it.each(['chrome://settings', 'file:///test', 'chrome-extension://id', 'not a URL'])(
  'ignores restricted URLs %s',
  (url) => {
    expect(currentPage(url)).toBeUndefined();
  },
);
it.each([
  'http://localhost:3000',
  'javascript:alert(1)',
  'data:text/html,test',
  'https://user:pass@example.org',
  'https://example.org/?q=a&token=secret',
  'https://example.org/#access_token=value',
  'https://example.org/?%61pi_key=secret',
  'https://example.org/path?X-Amz-Signature=secret',
])('rejects unsafe saved URLs %s', (url) => {
  expect(() => privateUrl(url)).toThrow();
});
it('keeps ordinary queries and fragments', () => {
  const url = 'https://example.org/account?view=saved#new';
  expect(privateUrl(url).href).toBe(url);
});
it('stores only the project root', () => {
  expect(
    validateShortcut({
      id: '1',
      kind: 'project',
      name: ' example ',
      url: 'https://github.com/org/proj/pull/42?token=example',
    }),
  ).toEqual({ id: '1', kind: 'project', name: 'example', url: 'https://github.com/org/proj' });
});

const server = {
  id: '1',
  kind: 'server',
  service: 'sonarr',
  name: 'TV',
  url: 'http://example.net:8989/media',
} as const;

it.each([
  'https://name:secret@nas',
  'http://nas?apikey=123',
  'http://nas#settings',
  'http://nas/%2f',
  'file:///root',
  'http://nas/%61pi_key=secret',
])('rejects unsafe server %s', (url) => {
  expect(() => validateShortcut({ ...server, url })).toThrow();
});

it('limits HTTP navigation to an explicit saved server including its port and path', () => {
  const saved = [validateShortcut(server)];
  expect(saved[0]?.url).toBe(server.url + '/');
  const ok = server.url + '/activity/queue';
  expect(navigationUrl(ok, saved)).toBe(ok);
  expect(() => navigationUrl(ok, [])).toThrow();
  for (const raw of [
    'http://example.net/media/',
    server.url + '-other/',
    server.url + '/../other',
    server.url + '?token=1',
    'http://user@example.net:8989/media/',
    'http://example.net.attacker:8989/media/',
  ]) {
    expect(() => navigationUrl(raw, saved)).toThrow();
  }
});
