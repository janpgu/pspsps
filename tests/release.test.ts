import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { listingReport, verifyPackage } from '../scripts/release-report';
import { releaseVersion } from '../scripts/release-version';

it('keeps stable labels and identifies each candidate separately', () => {
  expect(releaseVersion('0.9.7')).toBe('0.9.7');
  expect(releaseVersion('0.9.7', '1')).toBe('0.9.7-rc.1');
  expect(releaseVersion('0.9.7', '12')).toBe('0.9.7-rc.12');
});

it.each(['0', '-1', '01', 'rc.1', '1.2', '1/2', ' 2'])('rejects invalid RC number %s', (rc) => {
  expect(() => releaseVersion('0.9.7', rc)).toThrow('positive integer');
});

it.each(['0.0.0', '01.2.3', '1.0.65536', '0.9.7-rc.1'])(
  'rejects invalid base version %s',
  (version) => {
    expect(() => releaseVersion(version)).toThrow('numeric');
  },
);

it('requires a manual store run and defaults to no writes', () => {
  const workflow = parse(readFileSync('.github/workflows/chrome-web-store.yml', 'utf8'));
  expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
  const mode = workflow.on.workflow_dispatch.inputs.mode;
  expect(mode.default).toBe('Dry run');
  expect(mode.options).toEqual([
    'Dry run',
    'Upload only',
    'Submit for review',
    'Submit and publish',
  ]);
});

const prior = {
  version: '0.9.2',
  name: 'pspsps',
  description: 'Open links',
  permissions: ['storage'],
  optional: ['https://example.org/*'],
  icon: 'old',
  services: 78,
  shortcuts: 621,
};

it('flags the listing fields affected by package changes', () => {
  const report = listingReport(
    prior,
    {
      ...prior,
      version: '0.9.7-rc.1',
      description: 'Open shortcuts',
      permissions: ['storage', 'unlimitedStorage'],
      optional: [],
      icon: 'new',
      services: 84,
      shortcuts: 759,
    },
    'the latest stable GitHub release',
  );
  expect(report).toContain('0.9.7-rc.1');
  expect(report).toContain('latest stable GitHub release (0.9.2)');
  expect(report).toContain('621 → 759');
  expect(report).toContain('78 → 84');
  expect(report).toContain('Added permissions: unlimitedStorage');
  expect(report).toContain('Removed optional permissions: https://example.org/*');
  expect(report).toContain('icon changed');
  expect(report).toContain('description changed');
});

it('avoids flagging unchanged fields on version-only updates', () => {
  const report = listingReport(
    prior,
    { ...prior, version: '0.9.3' },
    'the published Chrome version',
  );
  expect(report).not.toMatch(/Added|Removed|changed|Update any counts/);
});

it('requires a matching checksum and rejects a candidate renamed as a stable ZIP', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pspsps-test-'));
  const name = 'pspsps-0.9.7-chrome.zip';
  const file = join(dir, name);
  function pack(version_name?: string) {
    const manifest = { name: 'pspsps', version: '0.9.7', version_name };
    const zip = zipSync({ 'manifest.json': Buffer.from(JSON.stringify(manifest)) });
    writeFileSync(file, zip);
    const digest = createHash('sha256').update(zip).digest('hex');
    writeFileSync(join(dir, 'SHA256SUMS'), `${digest}  ${name}\n`);
  }
  try {
    pack();
    expect(verifyPackage(dir, '0.9.7')).toBe(file);
    writeFileSync(file, 'changed');
    expect(() => verifyPackage(dir, '0.9.7')).toThrow('Checksum mismatch');
    pack('0.9.7-rc.1');
    expect(() => verifyPackage(dir, '0.9.7')).toThrow('manifest');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
