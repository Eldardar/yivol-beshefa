import type { Metadata } from "next";
import Link from "next/link";
import { CommunityMap } from "@/components/site/community-map";
import { Arrow } from "@/components/site/marks";
import { PageHead } from "@/components/site/page-head";
import { SitePhoto } from "@/components/site/photo";
import { siteContent } from "@/content/site";
import { sitePath } from "@/lib/hosts";

const c = siteContent("he");
const p = c.communitiesPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/communities" } };

export default function CommunitiesPage() {
  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} photo={{ alt: "קהילת עובדי אדמה בשטח", brief: "צוות הקהילה בשטח בתחילת יום עבודה, צילום רחב עם הנוף", tone: "forest" }} />

      <section className="s-section s-section--tight" aria-labelledby="inside">
        <div className="s-wrap">
          <p id="inside" className="s-eyebrow" style={{ marginBlockEnd: "2rem" }}>{p.inside.eyebrow}</p>
          <ol className="s-numbered">
            {p.inside.items.map((item, i) => <li key={item.title} className="s-reveal"><span className="s-index">0{i + 1}</span><h3>{item.title}</h3><p>{item.text}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="s-section s-tone-sand" aria-labelledby="list">
        <div className="s-wrap" style={{ display: "grid", gap: "clamp(2rem, 5vw, 3.5rem)" }}>
          <h2 id="list" className="s-h2">{p.listTitle}</h2>
          <CommunityMap
            communities={c.communities.map(community => ({ slug: community.slug, name: community.name, tagline: community.tagline, region: community.region, coordinates: community.coordinates, placeholder: community.placeholder, href: sitePath(`/communities/${community.slug}`) }))}
            regions={c.regions}
            labels={{ empty: p.labels.mapEmpty, todo: p.labels.mapTodo, noRegion: p.labels.noRegion, open: p.labels.open }}
          />
        </div>
      </section>

      <section className="s-section" aria-label={p.listTitle}>
        <div className="s-wrap" style={{ display: "grid", gap: "clamp(3rem, 7vw, 5rem)" }}>
          {c.communities.map((community, i) => (
            <Link key={community.slug} href={sitePath(`/communities/${community.slug}`)} className={`s-cardlink s-split ${i % 2 ? "s-split--flip" : ""}`}>
              <div className="s-split__media"><SitePhoto photo={community.photos[0]!} ratio="3 / 2" sizes="(min-width: 900px) 58vw, 100vw" /></div>
              <div className="s-split__text" style={{ display: "grid", gap: "1rem" }}>
                <p className="s-meta"><span>{c.regions.find(r => r.key === community.region)?.name ?? p.labels.noRegion}</span>{community.placeholder && <span className="s-todo">{c.ui.todo}</span>}</p>
                <h3 className="s-h2">{community.name}</h3>
                <p className="s-body">{community.tagline}</p>
                <span className="s-link">{p.labels.open} <Arrow /></span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
