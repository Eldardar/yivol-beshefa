import type { MetadataRoute } from "next";
import { siteContent } from "@/content/site";
import { SITE_PATHS, hostSplit } from "@/lib/hosts";

export const dynamic = "force-dynamic";

// Public-site pages only; the platform is never listed. Empty until the hostname split is live.
export default function sitemap(): MetadataRoute.Sitemap {
  const split = hostSplit();
  if (!split) return [];
  const c = siteContent("he");
  const paths = [
    ...SITE_PATHS,
    ...c.communities.filter(x => !x.placeholder).map(x => `/communities/${x.slug}`),
    ...c.journal.filter(x => !x.placeholder).map(x => `/field-journal/${x.slug}`),
  ];
  return paths.map(path => ({ url: new URL(path, split.site).toString(), changeFrequency: path === "/" ? "weekly" : "monthly", priority: path === "/" ? 1 : 0.7 }));
}
