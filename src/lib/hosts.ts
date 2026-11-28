// The same deployment serves two hostnames: the public website (SITE_ORIGIN, e.g. https://yevul-beshefa.com)
// and the platform (APP_ORIGIN, e.g. https://app.yevul-beshefa.com). Until both are set, the split is off and
// every hostname serves the platform exactly as before.

export type HostKind = "app" | "site";

/**
 * Public-site pages, as visitors see them. They live under src/app/site/ and are reached by rewrite.
 * Each must not collide with a platform route (src/app/*), or the platform domain would send it to the site.
 */
export const SITE_PATHS = ["/", "/story", "/communities", "/farmers", "/technology", "/experiences", "/field-journal", "/join", "/contact"] as const;
/** Paths served as-is on both hostnames (the public site's form endpoint). */
const SHARED_PREFIXES = ["/api/public/"] as const;

export function isSharedPath(pathname: string): boolean {
  return SHARED_PREFIXES.some(prefix => pathname.startsWith(prefix));
}
/** Internal prefix of the public-site pages in the app router. Never shown in a visitor's address bar. */
export const SITE_PREFIX = "/site";

function parseOrigin(name: string, value: string | undefined): string | undefined {
  if (!value) return undefined;
  let parsed: URL;
  try { parsed = new URL(value); } catch { throw new Error(`${name} אינו תקין`); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) throw new Error(`${name} אינו תקין`);
  return parsed.origin;
}

/** The platform's origin. PUBLIC_ORIGIN is the older name and is still honoured. */
export function appOrigin(): string | undefined {
  return process.env.APP_ORIGIN ? parseOrigin("APP_ORIGIN", process.env.APP_ORIGIN) : parseOrigin("PUBLIC_ORIGIN", process.env.PUBLIC_ORIGIN);
}

export function siteOrigin(): string | undefined {
  return parseOrigin("SITE_ORIGIN", process.env.SITE_ORIGIN);
}

/** Both origins when the hostname split is on, otherwise undefined. */
export function hostSplit(): { app: string; site: string } | undefined {
  const app = appOrigin(), site = siteOrigin();
  return app && site ? { app, site } : undefined;
}

export function isSitePath(pathname: string): boolean {
  return SITE_PATHS.some(path => path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`));
}

/** Absolute link to a platform page, for use from public-site pages and emails. */
export function appLink(path: string): string {
  const origin = hostSplit()?.app;
  return origin ? new URL(path, origin).toString() : path;
}

/**
 * Link to a public-site page from within the public site. With the split on that is the visitor-facing path;
 * with it off (before launch) the pages are only reachable under the internal prefix.
 */
export function sitePath(path: string): string {
  return hostSplit() ? path : `${SITE_PREFIX}${path === "/" ? "" : path}`;
}

/** Absolute link to a public-site page. */
export function siteLink(path: string): string {
  const origin = hostSplit()?.site;
  return origin ? new URL(path, origin).toString() : `${SITE_PREFIX}${path === "/" ? "" : path}`;
}
