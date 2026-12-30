import { createSearch } from '../src/core/search';
import { serviceDetails } from '../src/core/explore';
import {
  shortcutCount,
  serverIds,
  type Catalog,
  type Service,
  type Shortcut,
} from '../src/core/types';

declare const __CATALOG__: Catalog;
const catalog = __CATALOG__;
export const services = catalog.services;
export const total = shortcutCount(services);

// Both demos use the same example tab and local shortcuts, independent of the visitor's browser.
const page = new URL('https://github.com/janpgu/pspsps');
const saved: Shortcut[] = serverIds.map((service) => ({
  kind: 'server',
  service,
  id: service,
  name: service,
  url: service === 'jira' ? 'https://team.example.org/' : 'https://' + service + '.example.org/',
}));
saved.push({ kind: 'project', id: 'kronk', name: 'kronk', url: 'https://github.com/janpgu/kronk' });
const market = 'de';
const profile = 'janpgu';
export const search = createSearch(catalog, page, saved, market, undefined, profile);
export function examples(service: Service) {
  return serviceDetails(service, saved, market, page, undefined, profile).rows;
}
