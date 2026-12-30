const stores = [
  ['au', 'Australia', 'com.au'],
  ['be', 'Belgium', 'com.be'],
  ['br', 'Brazil', 'com.br'],
  ['ca', 'Canada', 'ca'],
  ['eg', 'Egypt', 'eg'],
  ['fr', 'France', 'fr'],
  ['de', 'Germany', 'de', 'deutschland'],
  ['in', 'India', 'in'],
  ['ie', 'Ireland', 'ie'],
  ['it', 'Italy', 'it', 'italia'],
  ['jp', 'Japan', 'co.jp'],
  ['mx', 'Mexico', 'com.mx'],
  ['nl', 'Netherlands', 'nl'],
  ['pl', 'Poland', 'pl'],
  ['sa', 'Saudi Arabia', 'sa'],
  ['sg', 'Singapore', 'sg'],
  ['za', 'South Africa', 'co.za'],
  ['es', 'Spain', 'es', 'españa'],
  ['se', 'Sweden', 'se'],
  ['tr', 'Turkey', 'com.tr'],
  ['ae', 'United Arab Emirates', 'ae', 'uae'],
  ['uk', 'United Kingdom', 'co.uk', 'gb'],
  ['us', 'United States', 'com', 'usa'],
] as const;

export const marketplaces = stores.map(([code, name, suffix, alias]) => ({
  code,
  name,
  domain: 'amazon.' + suffix,
  terms: [suffix.replace('.', ' '), code, name.toLowerCase(), alias ?? code],
}));

export function currentMarket(page?: URL) {
  if (page?.protocol !== 'https:' || page.port) return;
  return marketplaces.find(
    ({ domain }) => page.hostname === domain || page.hostname === 'www.' + domain,
  );
}

// Country codes only have special meaning in Amazon searches.
export function amazonQuery(query: string) {
  if (/\b(amazon|prime)\b/.test(query)) {
    const padded = ' ' + query + ' ';
    for (const store of marketplaces) {
      const term = store.terms.find((part) => padded.includes(' ' + part + ' '));
      if (term) return { query: padded.replace(' ' + term + ' ', ' ').trim(), store };
    }
  }
  return { query, store: undefined };
}
