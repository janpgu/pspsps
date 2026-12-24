import type { Shortcut } from './types';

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
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    return;
  }
}

export function privateUrl(raw: string): URL {
  const url = currentPage(raw.trim());
  if (!url || !/^https:\/\/[^/\\\s]/i.test(raw.trim())) {
    throw new Error('Use an HTTPS address without a username or password.');
  }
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
  return url;
}

export function validateShortcut(input: Shortcut): Shortcut {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80 || !/[\p{L}\p{N}]/u.test(name))
    throw new Error('Choose a name with at least one letter or number.');
  if (input.kind === 'project') {
    const url = currentPage(input.url);
    const project = url && repository(url);
    if (!project) throw new Error('Enter a GitHub repository URL.');
    return { ...input, name, url: 'https://github.com/' + project };
  }
  if (input.kind !== 'link') throw new Error('Unknown shortcut type.');
  return { ...input, name, url: privateUrl(input.url).href };
}
