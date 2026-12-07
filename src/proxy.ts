import { NextResponse, type NextRequest } from "next/server";
import { SITE_PREFIX, hostSplit, isSharedPath, isSitePath } from "@/lib/hosts";
import { HANDOFF_NEXT_HEADER, canonicalOrigin, isLegacyHost, requestHost } from "@/lib/domain-move";
import { escapeHtml } from "@/lib/http";
import { sessionCookieOptions } from "@/lib/session-cookie";

// Routes each request by the hostname it arrived on (see src/lib/hosts.ts and src/lib/domain-move.ts):
// - public site (SITE_ORIGIN): its pages are rewritten to src/app/site/*; platform paths move to the platform's
//   domain, carrying the login across (legacy flow below), so old links, bookmarks, home-screen icons and emails keep working.
// - platform (APP_ORIGIN): unchanged, except public-site paths other than "/" go to the public site.
// - LEGACY_HOSTS: retired hostnames; everything moves to the platform's domain, with the login.
// Unknown hostnames (e.g. Railway's own *.up.railway.app domain) are served as the platform.

// Paths an old hostname keeps serving itself: push notifications already subscribed there keep working
// (service worker, subscribe/unsubscribe), open tabs can still load assets and notice the new version, and the handoff runs.
const LEGACY_PASS_THROUGH = ["/_next/", "/sw.js", "/api/push/", "/api/version", "/api/handoff/", "/icons/", "/manifest.webmanifest", "/favicon.ico", "/logo.png", "/robots.txt", "/sitemap.xml"];

export function proxy(req: NextRequest) {
  const res = route(req);
  // Workers' sessions start over whenever they use the app (src/lib/services/auth.ts), so their cookies do too.
  // Only on page loads that pass through: never on redirects, and never on posts, which may be the ones that log out.
  const session = req.cookies.get("yivol_session")?.value, csrf = req.cookies.get("yivol_csrf")?.value;
  if (session && csrf && req.method === "GET" && req.headers.get("sec-fetch-dest") === "document" && res.headers.get("x-middleware-next") === "1") {
    res.cookies.set("yivol_session", session, sessionCookieOptions());
    res.cookies.set("yivol_csrf", csrf, sessionCookieOptions());
  }
  return res;
}

function route(req: NextRequest) {
  const split = hostSplit();
  const hostname = requestHost(req.headers);
  const { pathname, search } = req.nextUrl;

  const to = (origin: string, path: string) => {
    const target = new URL(`${path}${search}`, origin);
    // Next turns a redirect to its own address into a relative one, which would keep the browser on this hostname.
    // That only happens in dev, when SITE_ORIGIN is plain localhost, so send the browser there with a tiny page instead.
    if (target.host === req.nextUrl.host && target.hostname !== hostname) {
      const href = escapeHtml(target.href);
      return new NextResponse(`<!doctype html><meta http-equiv="refresh" content="0;url=${href}"><a href="${href}">${href}</a>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    return NextResponse.redirect(target, 308);
  };

  if (split) {
    const siteHost = new URL(split.site).hostname;
    if (hostname === `www.${siteHost}`) return to(split.site, pathname);
    if (isSharedPath(pathname)) return NextResponse.next();
    // The internal prefix is never a public address.
    if (pathname === SITE_PREFIX || pathname.startsWith(`${SITE_PREFIX}/`)) return to(split.site, pathname.slice(SITE_PREFIX.length) || "/");

    if (hostname === siteHost) {
      // The platform was installed to home screens from this domain; its launch URL opens the platform, not the website.
      const pwaLaunch = pathname === "/" && req.nextUrl.searchParams.get("source") === "pwa";
      if (isSitePath(pathname) && !pwaLaunch) {
        const url = req.nextUrl.clone();
        url.pathname = pathname === "/" ? SITE_PREFIX : `${SITE_PREFIX}${pathname}`;
        return NextResponse.rewrite(url);
      }
      return moveToPlatform(req, pwaLaunch ? "/" : `${pathname}${search}`);
    }

    if (hostname === new URL(split.app).hostname) {
      return pathname !== "/" && isSitePath(pathname) ? to(split.site, pathname) : NextResponse.next();
    }
  }

  if (isLegacyHost(hostname)) return moveToPlatform(req, `${pathname}${search}`);
  return NextResponse.next();
}

/** Sends a platform request from an old hostname to the platform's domain, carrying the login across. */
function moveToPlatform(req: NextRequest, target: string) {
  const origin = canonicalOrigin();
  const { pathname } = req.nextUrl;
  if (!origin) return NextResponse.next();
  if (LEGACY_PASS_THROUGH.some(p => pathname === p || pathname.startsWith(p))) return NextResponse.next();
  // Form posts from tabs left open on the old domain are answered here; the next page load moves them.
  if (req.method !== "GET" && req.method !== "HEAD") return NextResponse.next();
  // Client-side navigations and prefetches: a plain redirect (the browser falls back to a full page load, which lands below).
  const dest = req.headers.get("sec-fetch-dest");
  const isDocument = dest ? dest === "document" : !req.headers.has("rsc");
  if (!isDocument) return NextResponse.redirect(new URL(target, origin), 302);
  if (req.cookies.has("yivol_session")) {
    // The route handler still sees the original URL after a rewrite, so the destination travels in a header.
    const headers = new Headers(req.headers);
    headers.set(HANDOFF_NEXT_HEADER, target);
    return NextResponse.rewrite(new URL("/api/handoff/start", req.url), { request: { headers } });
  }
  const finish = new URL("/api/handoff/finish", origin);
  finish.searchParams.set("next", target);
  return NextResponse.redirect(finish, 302);
}

export const config = {
  // Skip Next's own assets and public files (anything with an extension: images, sw.js, robots.txt…);
  // they are served on every hostname.
  matcher: ["/((?!_next/|.*\\.[^/]+$).*)"],
};
