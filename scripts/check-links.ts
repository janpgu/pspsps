import { setTimeout as delay } from 'node:timers/promises';
import { compileCatalog } from './registry.ts';
import type { Service } from '../src/core/types.ts';

export function publicLinks(service: Service) {
  if (service.origin === 'server') return [];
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
      /(?:^|[/.])(?:login|signin|sign-in|servicelogin|oauth|auth-redirect)(?:[/?#.]|$)/i.test(
        location,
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
    return { status, label };
  } catch {
    return { status: 0, label: 'review' };
  }
}

async function check(service: Service, scheduled: boolean) {
  const links = publicLinks(service);
  for (const url of links) {
    const { status, label } = await probe(url);
    if (label === 'missing') process.exitCode = 1;
    console.log(label, status || 'network', url);
    if (!status || status === 429) {
      console.warn('Stopped checking', service.id, 'after a connection error or rate limit.');
      if (!scheduled) process.exitCode = 1;
      break;
    }
    await delay(500);
  }
}

if (import.meta.main) {
  const scheduled = process.argv.includes('--scheduled');
  const ids = process.argv.slice(2).filter((id) => id !== '--scheduled');
  const services = compileCatalog().services.filter((service) => service.origin !== 'server');
  for (const id of ids) {
    if (!services.some((service) => service.id === id))
      throw new Error('Unknown public service: ' + id);
  }
  const queue = services.filter((service) => !ids.length || ids.includes(service.id));
  async function worker() {
    for (let service = queue.shift(); service; service = queue.shift())
      await check(service, scheduled);
  }
  await Promise.all([worker(), worker(), worker()]);
}
