import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const files = {};
for (const name of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!name.isFile()) continue;
  const path = join(name.parentPath, name.name);
  files[relative('dist', path).replaceAll('\\', '/')] = readFileSync(path);
}
const sorted = Object.fromEntries(
  Object.keys(files)
    .sort()
    .map((path) => [path, files[path]]),
);
// ZIP timestamps use local time. Keep identical builds byte-for-byte comparable.
writeFileSync('pspsps-chrome.zip', zipSync(sorted, { mtime: new Date(2000, 0, 1) }));
