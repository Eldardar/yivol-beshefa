import { appOrigin, hostSplit } from "@/lib/hosts";

// Moving the platform to its own domain: platform requests that reach an old hostname are sent to the platform's
// origin (APP_ORIGIN, or the older PUBLIC_ORIGIN), carrying the login across so users don't have to sign in again.
// Old hostnames are the public site's hostname once the split is on (it keeps serving the website, but no longer the
// platform), plus any listed in LEGACY_HOSTS.

export const MOVED_COOKIE = "yivol_moved";
export const HANDOFF_NEXT_HEADER = "x-handoff-next";

export function canonicalOrigin(): string | undefined {
  try { return appOrigin(); } catch { return undefined; }
}

function legacyHosts(): string[] {
  const listed = (process.env.LEGACY_HOSTS ?? "").split(",").map(h => h.trim().toLowerCase()).filter(Boolean);
  const split = hostSplit();
  return split ? [...listed, new URL(split.site).hostname] : listed;
}

export function requestHost(headers: Headers): string {
  return (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").split(",")[0]!.trim().toLowerCase().replace(/:\d+$/, "");
}

export function isLegacyHost(host: string): boolean {
  const origin = canonicalOrigin();
  return Boolean(origin && host && host !== new URL(origin).hostname && legacyHosts().includes(host));
}

// Only same-app paths: "/x", never "//evil.com" or absolute URLs.
export function safeNextPath(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}
