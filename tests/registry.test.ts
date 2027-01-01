import { readdirSync } from 'node:fs';
import { shortcutCount } from '../src/core/types';
import { it, expect } from 'vitest';
import { compileCatalog, validateService } from '../scripts/registry';
const github = compileCatalog().services.find((s) => s.id === 'github')!;
it('validates every shipped service', () => {
  const { services } = compileCatalog();
  const files = readdirSync('registry').filter((file) => file.endsWith('.yaml'));
  expect(services.map((site) => site.id).sort()).toEqual(
    [...files.map((file) => file.slice(0, -5)), 'chrome'].sort(),
  );
  const keys = services.flatMap((service) =>
    service.destinations.map((page) => service.id + ':' + page.id),
  );
  expect(shortcutCount(services)).toBe(new Set(keys).size);
});
it.each([
  '//example.org',
  'https://example.org',
  '/go?url=https://example.org',
  '/abc/../redirect',
  '/{owner}/{repo}/{unknown}',
  '/a%2fb',
  '/foo\\bar',
])('rejects unsafe route %s', (path) => {
  const destination = { ...github.destinations[0], context: undefined, path };
  expect(() => validateService({ ...github, destinations: [destination] })).toThrow();
});
it('rejects duplicate IDs, wrong origins and unsupported fields', () => {
  expect(() =>
    validateService({ ...github, destinations: [...github.destinations, ...github.destinations] }),
  ).toThrow();
  expect(() => validateService({ ...github, origin: 'https://github.com.example.org' })).toThrow();
  expect(() => validateService({ ...github, script: 'run()' })).toThrow();
});

it('rejects origin overrides outside a service and fixed hosts on private apps', () => {
  const destination = { ...github.destinations[0], origin: 'https://mail.google.com' };
  expect(() => validateService({ ...github, destinations: [destination] })).toThrow('origin');
  expect(() => validateService({ ...github, id: 'sonarr' })).toThrow('origin');
  expect(() => validateService({ ...github, origin: 'server' })).toThrow('origin');
});

it('allows profile substitution only in a GitHub username path', () => {
  const profile = github.destinations.find((d) => d.id === 'profile')!;
  expect(() =>
    validateService({ ...github, destinations: [{ ...profile, path: '/settings/{username}' }] }),
  ).toThrow('profile');
  expect(() =>
    validateService({
      ...github,
      id: 'reddit',
      origin: 'https://www.reddit.com',
      destinations: [profile],
    }),
  ).toThrow('profile');
});

it('keeps repository paths on GitHub even with a separate host for gists', () => {
  const action = { ...github.destinations[0], origin: 'https://gist.github.com' };
  expect(() => validateService({ ...github, destinations: [action] })).toThrow('repository');
});

it('rejects prefilled recipients on the Gmail compose link', () => {
  const gmail = compileCatalog().services.find((s) => s.id === 'gmail')!;
  const compose = gmail.destinations.find((d) => d.id === 'compose')!;
  const path = compose.path + '&to=someone@example.org';
  expect(() => validateService({ ...gmail, destinations: [{ ...compose, path }] })).toThrow(
    'Unsafe',
  );
});

it('requires a visible explanation for links that create files on opening', () => {
  const drive = compileCatalog().services.find((s) => s.id === 'drive')!;
  const doc = drive.destinations.find((d) => d.id === 'new-document')!;
  expect(() => validateService({ ...drive, destinations: [{ ...doc, hint: undefined }] })).toThrow(
    'Describe',
  );
});

it('requires a preferred command to be an alias of its own destination', () => {
  const actions = github.destinations.find((d) => d.id === 'actions')!;
  const validate = (command: string) =>
    validateService({ ...github, destinations: [{ ...actions, command }] });
  expect(validate('workflows').destinations[0]?.command).toBe('workflows');
  expect(() => validate('github ci')).toThrow('existing alias');
  expect(() => validate('pr')).toThrow('existing alias');
  expect(() => validate(' ')).toThrow();
});

it('never advertises the shared Google cancellation alias as a unique shortcut', () => {
  const google = compileCatalog().services.find((s) => s.id === 'google')!;
  const destinations = google.destinations.map((d) =>
    d.id === 'one' ? { ...d, command: 'cancel' } : d,
  );
  expect(() => validateService({ ...google, destinations })).toThrow('Conflicting alias');
});

it('rejects duplicate paths and ambiguous names after punctuation and case folding', () => {
  const first = github.destinations[0]!;
  const second = github.destinations[1]!;
  const validate = (overrides: Partial<typeof second>) => () =>
    validateService({ ...github, destinations: [first, { ...second, ...overrides }] });
  expect(validate({ aliases: ['CI!'] })).toThrow('Conflicting alias');
  expect(validate({ aliases: ['!!!'] })).toThrow('Empty search term');
  expect(validate({ path: first.path })).toThrow('Duplicate route');
});

it('accepts only reviewed account links and preserves the Cloudflare dashboard origin', () => {
  const site = compileCatalog().services.find((s) => s.id === 'cloudflare')!;
  const destination = site.destinations.find((d) => d.id === 'domains')!;
  for (const path of [
    '/?to=https://example.org',
    '/?to=//example.org',
    '/?to=/:account/domains&next=example.org',
  ]) {
    expect(() => validateService({ ...site, destinations: [{ ...destination, path }] })).toThrow(
      'Unsafe',
    );
  }
});
