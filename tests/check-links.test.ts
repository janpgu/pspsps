import { expect, it, vi } from 'vitest';
import { publicLinks, probe } from '../scripts/check-links';
import { compileCatalog } from '../scripts/registry';

const services = compileCatalog().services;
const links = (id: string) => publicLinks(services.find((service) => service.id === id)!);

it('checks only public pages, using sample context and deduplicating fragments', () => {
  for (const service of services.filter((service) => service.origin === 'server')) {
    expect(publicLinks(service)).toEqual([]);
  }
  expect(links('chrome')).toEqual([]);
  expect(links('github')).toContain('https://github.com/microsoft/vscode/actions');
  expect(links('github')).not.toContain('https://github.com/microsoft/vscode/settings');
  expect(links('gmail')).toEqual(['https://mail.google.com/', 'https://mail.google.com/mail/u/0/']);
  expect(links('google').some((url) => url.startsWith('https://myaccount.google.com/'))).toBe(true);
});

it.each([
  [200, 'reachable'],
  [302, 'review'],
  [401, 'sign-in'],
  [403, 'blocked'],
  [404, 'missing'],
  [410, 'missing'],
  [429, 'review'],
] as const)('reports HTTP %i without following redirects', async (status, label) => {
  const request = vi.fn(async () => new Response('', { status }));
  const url = 'https://example.org/';
  expect(await probe(url, request)).toEqual({ status, label });
  expect(request).toHaveBeenCalledExactlyOnceWith(
    url,
    expect.objectContaining({ redirect: 'manual', credentials: 'omit' }),
  );
});

it('reports a login redirect without following it', async () => {
  const request = vi.fn(
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://accounts.example.org/ServiceLogin?next=/account' },
      }),
  );
  expect(await probe('https://example.org/', request)).toEqual({ status: 302, label: 'sign-in' });
  expect(request).toHaveBeenCalledTimes(1);
});

it.each([
  ['/users/sign_in?next=/projects', 'sign-in'],
  ['/moved?return=/login', 'review'],
  ['/go#/signin', 'review'],
])('classifies only the redirect target for %s', async (location, label) => {
  const request = async () => new Response(null, { status: 302, headers: { location } });
  expect(await probe('https://example.org/', request)).toEqual({ status: 302, label });
});
