import { setTimeout as delay } from 'node:timers/promises';
import { compileCatalog } from './registry.ts';
import type { Service } from '../src/core/types.ts';

export function publicLinks(service: Service) {
  if (!service.origin.startsWith('https://')) return [];
  const links = new Set([service.origin + '/']);
  for (const { path, origin, hint } of service.destinations) {
    // Admin routes can intentionally return 404 to anonymous visitors.
    if (
      hint === 'Admin' ||
      hint === 'Workspace owner' ||
      hint === 'Requires deployments' ||
      hint === 'When enabled'
    )
      continue;
    const route = path
      .replace('{owner}/{repo}', 'microsoft/vscode')
      .replace('{account}', '0')
      .replace('{username}', 'octocat');
    const url = new URL(route, origin ?? service.origin);
    url.hash = '';
    links.add(url.href);
  }
  return [...links];
}

export async function probe(url: string, request = fetch) {
  try {
    const response = await request(url, {
      redirect: 'manual',
      credentials: 'omit',
      signal: AbortSignal.timeout(8000),
    });
    await response.body?.cancel();
    const { status } = response;
    const location = response.headers.get('location');
    const login =
      location &&
      /(?:^|[/.])(?:login|sign[_-]?in|servicelogin|oauth|auth-redirect)(?:[/?#.]|$)/i.test(
        location.split(/[?#]/, 1)[0]!,
      );
    const label =
      status === 404 || status === 410
        ? 'missing'
        : status === 401 || (status >= 300 && status < 400 && login)
          ? 'sign-in'
          : status === 403
            ? 'blocked'
            : response.ok
              ? 'reachable'
              : 'review';
    return { status, label } as const;
  } catch {
    return { status: 0, label: 'review' } as const;
  }
}

type Label = Awaited<ReturnType<typeof probe>>['label'];
type Counts = Record<Label | 'skipped', number>;

async function check(service: Service, scheduled: boolean, counts: Counts) {
  const links = publicLinks(service);
  for (const [index, url] of links.entries()) {
    const { status, label } = await probe(url);
    counts[label]++;
    if (label === 'missing') process.exitCode = 1;
    console.log(label, status || 'network', url);
    if (!status || status === 429) {
      const skipped = links.length - index - 1;
      counts.skipped += skipped;
      console.warn(
        'Stopped checking',
        service.id,
        'after a connection error or rate limit. Skipped',
        skipped,
      );
      if (!scheduled) process.exitCode = 1;
      break;
    }
    await delay(500);
  }
}

if (import.meta.main) {
  const scheduled = process.argv.includes('--scheduled');
  const ids = process.argv.slice(2).filter((id) => id !== '--scheduled');
  const services = compileCatalog().services.filter((service) =>
    service.origin.startsWith('https://'),
  );
  for (const id of ids) {
    if (!services.some((service) => service.id === id))
      throw new Error('Unknown public service: ' + id);
  }
  const queue = services.filter((service) => !ids.length || ids.includes(service.id));
  const counts: Counts = {
    reachable: 0,
    'sign-in': 0,
    blocked: 0,
    missing: 0,
    review: 0,
    skipped: 0,
  };
  async function worker() {
    for (let service = queue.shift(); service; service = queue.shift())
      await check(service, scheduled, counts);
  }
  await Promise.all([worker(), worker(), worker()]);
  console.log(
    'Public URLs:',
    Object.entries(counts)
      .map(([label, count]) => count + ' ' + label)
      .join(', '),
  );
}
