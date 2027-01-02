import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shortcutCount, type Catalog } from '../src/core/types.ts';
import { releaseVersion } from './release-version.ts';

function manifest(path: string): chrome.runtime.ManifestV3 {
  return JSON.parse(execFileSync('unzip', ['-p', path, 'manifest.json'], { encoding: 'utf8' }));
}

function downloadStable(tag: string, dir: string) {
  if (!tag.startsWith('v')) throw new Error('Expected a stable tag such as v0.9.7.');
  const version = releaseVersion(tag.slice(1));
  const release = JSON.parse(
    execFileSync('gh', ['release', 'view', tag, '--json', 'tagName,isDraft,isPrerelease'], {
      encoding: 'utf8',
    }),
  );
  if (release.tagName !== tag || release.isDraft !== false || release.isPrerelease !== false)
    throw new Error('Choose a published stable GitHub release.');

  const name = `pspsps-${version}-chrome.zip`;
  execFileSync('gh', [
    'release',
    'download',
    tag,
    '--dir',
    dir,
    '--pattern',
    name,
    '--pattern',
    'SHA256SUMS',
  ]);
  return verifyPackage(dir, version);
}

export function verifyPackage(dir: string, version: string) {
  const name = `pspsps-${releaseVersion(version)}-chrome.zip`;
  const path = join(dir, name);
  const digest = createHash('sha256').update(readFileSync(path)).digest('hex');
  const sums = readFileSync(join(dir, 'SHA256SUMS'), 'utf8').split(/\r?\n/);
  if (!sums.includes(`${digest}  ${name}`)) throw new Error(`Checksum mismatch for ${name}.`);
  execFileSync('unzip', ['-tq', path]);
  const pkg = manifest(path);
  if (pkg.name !== 'pspsps' || pkg.version !== version || (pkg.version_name ?? version) !== version)
    throw new Error('The manifest does not match the stable release.');
  return path;
}

function inspectPackage(path: string) {
  const pkg = manifest(path);
  const catalog: Catalog = JSON.parse(
    execFileSync('unzip', ['-p', path, 'catalog.json'], {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    }),
  );
  const icon = execFileSync('unzip', ['-p', path, 'icons/128.png']);
  return {
    version: pkg.version_name ?? pkg.version,
    name: pkg.name,
    description: pkg.description,
    permissions: [...(pkg.permissions ?? []), ...(pkg.host_permissions ?? [])],
    optional: [...(pkg.optional_permissions ?? []), ...(pkg.optional_host_permissions ?? [])],
    services: catalog.services.length,
    shortcuts: shortcutCount(catalog.services),
    icon: createHash('sha256').update(icon).digest('hex'),
  };
}

type PackageInfo = ReturnType<typeof inspectPackage>;

export function listingReport(before: PackageInfo, after: PackageInfo, baseline: string) {
  const lines = [
    `## Store listing review for ${after.version}`,
    `Compared with ${baseline} (${before.version}).`,
    '',
    `- Shortcuts: ${before.shortcuts} → ${after.shortcuts}`,
    `- Services: ${before.services} → ${after.services}`,
  ];
  for (const key of ['permissions', 'optional'] as const) {
    const added = after[key].filter((value) => !before[key].includes(value));
    const removed = before[key].filter((value) => !after[key].includes(value));
    const kind = key === 'optional' ? 'optional permissions' : 'permissions';
    if (added.length)
      lines.push(
        `- Added ${kind}: ${added.join(', ')}. Add justifications under Privacy practices.`,
      );
    if (removed.length)
      lines.push(`- Removed ${kind}: ${removed.join(', ')}. Review the disclosures.`);
  }
  if (before.shortcuts !== after.shortcuts || before.services !== after.services)
    lines.push('- Update any counts in the listing and promotional images.');
  if (before.icon !== after.icon) lines.push('- The icon changed. Check the listing artwork.');
  if (before.name !== after.name || before.description !== after.description)
    lines.push('- The manifest name or description changed. Review the store copy.');
  lines.push(
    '',
    'Check screenshots, data use and the privacy policy in the Developer Dashboard. This comparison only inspects the packaged files.',
  );
  return lines.join('\n') + '\n';
}

export function writeReport(path: string, tag: string, baseline: string) {
  const dir = mkdtempSync(join(tmpdir(), 'pspsps-'));
  try {
    const prior = inspectPackage(downloadStable(tag, dir));
    const report = listingReport(prior, inspectPackage(path), baseline);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
    else console.log(report);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  if (process.argv[2] === 'verify') {
    downloadStable(process.env.TAG ?? '', '.');
  } else {
    const latest = execFileSync(
      'gh',
      ['release', 'view', '--json', 'tagName', '--jq', '.tagName'],
      { encoding: 'utf8' },
    ).trim();
    writeReport(
      `pspsps-${process.env.VERSION}-chrome.zip`,
      latest,
      'the latest stable GitHub release',
    );
  }
}
