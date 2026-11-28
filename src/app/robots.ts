import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { hostSplit } from "@/lib/hosts";

// Served on every hostname. Only the public site may be crawled; the platform (and everything before launch) may not.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const split = hostSplit();
  const host = ((await headers()).get("host") ?? "").split(":")[0]!.toLowerCase();
  if (!split || host !== new URL(split.site).hostname) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/"] }, sitemap: new URL("/sitemap.xml", split.site).toString(), host: split.site };
}
