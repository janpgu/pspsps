import { isServerId, type Shortcut } from './types';

const reservedOwners = new Set(
  'about account admin apps auth billing business codespaces collections contact copilot customer-stories dashboard discussions education enterprise enterprises events explore features gist github-apps home integrations issues join login logout marketplace new notifications organizations orgs passwords pricing pulls readme search security sessions settings signup site sponsors stars topics trending users'.split(
    ' ',
  ),
);

export function repository(url: URL): string | undefined {
  if (url.origin !== 'https://github.com' || url.username || url.password) return;
  const [, owner, repo] = url.pathname.split('/');
  if (!owner || !repo || reservedOwners.has(owner.toLowerCase())) return;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(owner)) return;
  if (!/^[a-z0-9._-]{1,100}$/i.test(repo) || /^\.+$/.test(repo)) return;
  return owner + '/' + repo;
}

export function currentPage(raw?: string): URL | undefined {
  if (!raw) return;
  try {
    const url = new URL(raw);
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url;
  } catch {
    return;
  }
}

export function privateUrl(raw: string): URL {
  const url = currentPage(raw.trim());
  if (!url || !/^https:\/\/[^/\\\s]/i.test(raw.trim())) {
    throw new Error('Use an HTTPS address without a username or password.');
  }
  checkSecrets(url);
  return url;
}

function checkSecrets(url: URL) {
  const sensitive =
    /(?:^|[?&#;/])(?:[\w.-]*token|api[_-]?key|password|passwd|secret|signature|x-amz-signature|code|session(?:id)?|authorization)=/i;
  let decoded: string;
  try {
    decoded = decodeURIComponent(url.href);
  } catch {
    throw new Error('Check the URL for invalid percent encoding.');
  }
  if (
    sensitive.test(decoded) ||
    /(?:gh[pousr]_|github_pat_|eyJ[\w-]+\.)[\w.-]{12,}/.test(decoded)
  ) {
    throw new Error('Remove credentials or sign-in tokens before saving.');
  }
}

function serverBase(raw: string): string {
  const url = currentPage(raw);
  if (!url || !/^https?:\/\/[^/\\\s]/i.test(raw.trim()) || /[?#\\\s]/.test(raw.trim())) {
    throw new Error('Use an HTTP or HTTPS server URL without credentials, a query or a fragment.');
  }
  checkSecrets(url);
  if (/%(?:2f|5c|25)/i.test(url.pathname) || /\/\//.test(url.pathname))
    throw new Error('Check the server path for encoded or repeated separators.');
  return url.href.replace(/\/?$/, '/');
}

export function onServer(url: URL, base: string) {
  const root = new URL(base);
  return (
    url.origin === root.origin &&
    (url.pathname === root.pathname.slice(0, -1) || url.pathname.startsWith(root.pathname))
  );
}

export function navigationUrl(raw: string, saved: Shortcut[]) {
  const url = currentPage(raw);
  if (
    url?.protocol === 'http:' &&
    saved.some((item) => item.kind === 'server' && onServer(url, item.url))
  ) {
    checkSecrets(url);
    return url.href;
  }
  return privateUrl(raw).href;
}

export function validateShortcut(input: unknown): Shortcut {
  if (
    !input ||
    typeof input !== 'object' ||
    !('id' in input) ||
    typeof input.id !== 'string' ||
    !input.id ||
    input.id.includes(':') ||
    !('name' in input) ||
    typeof input.name !== 'string' ||
    !('url' in input) ||
    typeof input.url !== 'string' ||
    !('kind' in input)
  )
    throw new Error('Invalid shortcut.');
  const { id, kind } = input;
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80 || !/[\p{L}\p{N}]/u.test(name))
    throw new Error('Choose a name with at least one letter or number.');
  if (kind === 'project') {
    const url = currentPage(input.url);
    const project = url && repository(url);
    if (!project) throw new Error('Enter a GitHub repository URL.');
    return { id, kind, name, url: 'https://github.com/' + project };
  }
  if (kind === 'server') {
    if (!('service' in input) || typeof input.service !== 'string' || !isServerId(input.service))
      throw new Error('Choose a supported server app.');
    return { id, kind, name, service: input.service, url: serverBase(input.url) };
  }
  if (kind !== 'link') throw new Error('Unknown shortcut type.');
  return { id, kind, name, url: privateUrl(input.url).href };
}

export function githubUsername(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid GitHub username.');
  const name = value.trim().replace(/^@/, '');
  if (
    !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(name) ||
    name.includes('--') ||
    reservedOwners.has(name.toLowerCase())
  )
    throw new Error('Enter a GitHub username, without a URL.');
  return name;
}
