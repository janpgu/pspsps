import { it, expect } from 'vitest';
import { compileCatalog, validateService } from '../scripts/registry';
const github = compileCatalog().services.find((s) => s.id === 'github')!;
it('validates every shipped service', () => {
  expect(compileCatalog().services.flatMap((service) => service.destinations)).toHaveLength(7);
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
