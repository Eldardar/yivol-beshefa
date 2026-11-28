import { NextResponse, type NextRequest } from "next/server";
import { SITE_PREFIX, hostSplit, isSharedPath, isSitePath } from "@/lib/hosts";
import { escapeHtml } from "@/lib/http";

// Routes each request by the hostname it arrived on (see src/lib/hosts.ts):
// - public site: its pages are rewritten to src/app/site/*; any other path (old links, emails) goes to the platform.
// - platform: unchanged, except public-site paths other than "/" go to the public site.
// Unknown hostnames (e.g. Railway's own *.up.railway.app domain) are served as the platform.
export function proxy(req: NextRequest) {
  const split = hostSplit();
  if (!split) return NextResponse.next();

  const hostname = (req.headers.get("host") ?? "").split(":")[0]!.toLowerCase();
  const siteHost = new URL(split.site).hostname, appHost = new URL(split.app).hostname;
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

  if (hostname === `www.${siteHost}`) return to(split.site, pathname);
  if (isSharedPath(pathname)) return NextResponse.next();
  // The internal prefix is never a public address.
  if (pathname === SITE_PREFIX || pathname.startsWith(`${SITE_PREFIX}/`)) return to(split.site, pathname.slice(SITE_PREFIX.length) || "/");

  if (hostname === siteHost) {
    if (!isSitePath(pathname)) return to(split.app, pathname);
    // The platform was installed to home screens from this domain; its launch URL opens the platform, not the website.
    if (pathname === "/" && req.nextUrl.searchParams.get("source") === "pwa") return NextResponse.redirect(new URL("/", split.app), 308);
    const url = req.nextUrl.clone();
    url.pathname = pathname === "/" ? SITE_PREFIX : `${SITE_PREFIX}${pathname}`;
    return NextResponse.rewrite(url);
  }

  if (hostname === appHost && pathname !== "/" && isSitePath(pathname)) return to(split.site, pathname);
  return NextResponse.next();
}

export const config = {
  // Skip Next's own assets and public files (anything with an extension); they are served on every hostname.
  matcher: ["/((?!_next/|.*\\.[^/]+$).*)"],
};
