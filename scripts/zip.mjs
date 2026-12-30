import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';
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
if (manifest.version !== pkg.version || manifest.name !== pkg.name)
  throw new Error('Rebuild before packaging. The manifest does not match package.json.');
const bytes = zipSync(sorted, { mtime: new Date(2000, 0, 1) });
writeFileSync('pspsps-chrome.zip', bytes);
writeFileSync(`pspsps-${pkg.version}-chrome.zip`, bytes);
