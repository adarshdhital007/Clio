/** Primary web app origin (popup link, homepage_url). */
export const PRODUCTION_ORIGIN = 'https://time.adarshdhital.me';

/** The Vite dev server (web/app/vite.config.ts pins the port). */
const DEV_ORIGIN = 'http://localhost:5173';

function parseOriginList(raw: string): string[] {
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * The web app origins this extension serves. Every message is checked against
 * this list, and it becomes externally_connectable (Chromium), the relay's
 * content-script matches (Firefox) and the DNR rules' initiatorDomains.
 *
 * Production origin always, plus localhost except in a store build
 * (CLIO_STORE_BUILD=1). CLIO_SITE_ORIGINS (comma-separated) replaces the whole
 * list. CLIO_EXTRA_SITE_ORIGINS adds more without replacing defaults.
 */
export const SITE_ORIGINS: string[] = (() => {
  if (process.env.CLIO_SITE_ORIGINS) {
    return parseOriginList(process.env.CLIO_SITE_ORIGINS);
  }
  const extras = parseOriginList(process.env.CLIO_EXTRA_SITE_ORIGINS ?? '');
  const base = [
    PRODUCTION_ORIGIN,
    ...(process.env.CLIO_STORE_BUILD === '1' ? [] : [DEV_ORIGIN]),
    ...extras,
  ];
  return [...new Set(base)];
})();

/**
 * Match patterns can't carry a port, so `http://localhost:5173` becomes
 * `http://localhost/*`. The exact origin, port included, is still enforced at
 * runtime against SITE_ORIGINS.
 */
export function matchPatternsFor(origins: string[]): string[] {
  return [...new Set(origins.map((o) => {
    const url = new URL(o);
    return `${url.protocol}//${url.hostname}/*`;
  }))];
}