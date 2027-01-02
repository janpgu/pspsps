import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';
import { releaseVersion } from './release-version.ts';
import pkg from '../package.json' with { type: 'json' };

const files = {};
for (const name of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!name.isFile()) continue;
  const path = join(name.parentPath, name.name);
  files[relative('dist', path).replaceAll('\\', '/')] = readFileSync(path);
}
for (const name of ['LICENSE', 'fonts/OFL.txt', 'THIRD-PARTY-NOTICES.md']) {
  if (!files[name]?.length) throw new Error('Missing license notice: ' + name);
}
const sorted = Object.fromEntries(
  Object.keys(files)
    .sort()
    .map((path) => [path, files[path]]),
);
// ZIP timestamps use local time. Keep identical builds byte-for-byte comparable.
const manifest = JSON.parse(sorted['manifest.json']);
const label = releaseVersion(pkg.version, process.env.RC_NUMBER);
if (
  manifest.version !== pkg.version ||
  manifest.name !== pkg.name ||
  (manifest.version_name ?? manifest.version) !== label
)
  throw new Error('Rebuild before packaging. The manifest does not match package.json.');
const bytes = zipSync(sorted, { mtime: new Date(2000, 0, 1) });
if (label === pkg.version) writeFileSync('pspsps-chrome.zip', bytes);
writeFileSync(`pspsps-${label}-chrome.zip`, bytes);
