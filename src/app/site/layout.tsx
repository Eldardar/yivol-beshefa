import type { Metadata } from "next";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { siteContent } from "@/content/site";
import { siteOrigin, sitePath } from "@/lib/hosts";
import "./site.css";

// Public website (served on SITE_ORIGIN; see src/proxy.ts). Pages here must never require a login.
// Typography: Heebo throughout (loaded by the root layout).

const content = siteContent("he");

// The website has no manifest, so it can't be installed: running full-screen here means a home-screen icon of the
// platform added before the split, whose launch URL ("/") is now the website. Send it to the platform's launch URL,
// which the server moves to the platform's domain with the login (src/proxy.ts). Runs as the page is parsed.
const LEGACY_APP_ICON = `try{if(matchMedia("(display-mode: standalone)").matches||navigator.standalone===true)location.replace("/?source=pwa")}catch(e){}`;

export function generateMetadata(): Metadata {
  const origin = siteOrigin();
  return {
    metadataBase: origin ? new URL(origin) : undefined,
    title: { default: content.home.meta.title, template: `%s · ${content.ui.brand}` },
    description: content.home.meta.description,
    manifest: null,
    appleWebApp: null,
    openGraph: { type: "website", locale: "he_IL", siteName: content.ui.brand, images: [{ url: "/logo.png", width: 512, height: 512, alt: content.ui.brand }] },
    twitter: { card: "summary" },
    // Until the hostname split is live the pages are only reachable under /site and must stay out of search.
    robots: origin ? undefined : { index: false, follow: false },
  };
}

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const { ui, nav } = content;
  const pageLabels: Record<string, string> = { "": "דף הבית", contact: ui.contact, join: ui.join, ...Object.fromEntries(nav.map(item => [item.href.slice(1), item.label])) };
  return (
    <div className="s-root">
      <script dangerouslySetInnerHTML={{ __html: LEGACY_APP_ICON }} />
      <SiteHeader
        brand={ui.brand}
        homeHref={sitePath("/")}
        nav={nav.map(item => ({ ...item, href: sitePath(item.href) }))}
        join={{ href: sitePath("/join"), label: ui.join }}
        contact={{ href: sitePath("/contact"), label: ui.contact }}
        labels={{ menu: ui.menu, closeMenu: ui.closeMenu, skip: ui.skipToContent }}
      />
      <main id="content" tabIndex={-1}>{children}</main>
      <SiteFooter content={content} />
      <WhatsAppButton content={content.whatsapp} pageLabels={pageLabels} communities={content.communities.map(({ slug, name }) => ({ slug, name }))} />
    </div>
  );
}
