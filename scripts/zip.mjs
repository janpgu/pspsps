import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const files = {};
for (const name of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!name.isFile()) continue;
  const path = join(name.parentPath, name.name);
  files[relative('dist', path).replaceAll('\\', '/')] = readFileSync(path);
}
writeFileSync('pspsps-chrome.zip', zipSync(files));
