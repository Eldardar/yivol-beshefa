import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Arrow } from "@/components/site/marks";
import { SitePhoto } from "@/components/site/photo";
import { findCommunity, siteContent } from "@/content/site";
import { sitePath } from "@/lib/hosts";

const c = siteContent("he");
const l = c.communitiesPage.labels;

export function generateStaticParams() {
  return c.communities.map(community => ({ slug: community.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const community = findCommunity((await params).slug);
  if (!community) return {};
  return {
    title: community.name,
    description: community.placeholder ? c.communitiesPage.meta.description : community.tagline,
    alternates: { canonical: `/communities/${community.slug}` },
    robots: community.placeholder ? { index: false } : undefined,
  };
}

/** Reusable community page: one template for every community in the content model. */
export default async function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const community = findCommunity((await params).slug);
  if (!community) notFound();
  const region = c.regions.find(r => r.key === community.region);
  const applyHref = `${sitePath("/join")}?community=${encodeURIComponent(community.slug)}#apply`;
  const [cover, ...gallery] = community.photos;
  const facts = [
    { label: l.region, value: region?.name ?? l.noRegion },
    { label: l.crops, value: community.crops.join(" · ") },
    { label: l.seasons, value: community.seasons },
  ];

  return (
    <>
      <header className="s-pagehead">
        <div className="s-wrap" style={{ display: "grid", gap: "1.5rem" }}>
          <Link href={sitePath("/communities")} className="s-link" style={{ justifySelf: "start", fontSize: "0.9375rem" }}><Arrow size={16} /> {l.back}</Link>
          {community.placeholder && <span className="s-todo" style={{ justifySelf: "start" }}>{c.ui.todo}</span>}
          <h1 className="s-h1 s-hero__line">{community.name}</h1>
          <p className="s-lede s-hero__fade">{community.tagline}</p>
        </div>
        {cover && <div className="s-wrap" style={{ marginBlockStart: "clamp(2rem, 5vw, 3.5rem)" }}><SitePhoto photo={cover} ratio="21 / 9" sizes="100vw" priority className="s-parallax" /></div>}
      </header>

      <section className="s-section s-section--tight" aria-label={l.region}>
        <div className="s-wrap" style={{ display: "grid", gap: "clamp(2rem, 5vw, 4rem)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))" }}>
          <p className="s-body" style={{ fontSize: "1.1875rem" }}>{community.description}</p>
          <dl style={{ margin: 0, display: "grid", borderBlockStart: "1px solid var(--s-line)" }}>
            {facts.map(fact => (
              <div key={fact.label} style={{ display: "grid", gridTemplateColumns: "8rem 1fr", gap: "1rem", paddingBlock: "1rem", borderBlockEnd: "1px solid var(--s-line)" }}>
                <dt style={{ fontWeight: 600 }}>{fact.label}</dt>
                <dd style={{ margin: 0, color: "var(--s-fg-muted)" }}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="s-section s-tone-cream" aria-labelledby="living">
        <div className="s-wrap s-split">
          <div className="s-split__media s-unveil">{gallery[0] && <SitePhoto photo={gallery[0]} ratio="4 / 3" sizes="(min-width: 900px) 58vw, 100vw" />}</div>
          <div className="s-split__text" style={{ display: "grid", gap: "2rem" }}>
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <h2 id="living" className="s-h3">{l.accommodation}</h2>
              <p className="s-body">{community.accommodation}</p>
            </div>
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <h2 className="s-h3">{l.lifestyle}</h2>
              <p className="s-body">{community.lifestyle}</p>
            </div>
          </div>
        </div>
      </section>

      {gallery.length > 1 && (
        <section className="s-section s-section--tight" aria-label={l.gallery}>
          <div className="s-wrap" style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 18rem), 1fr))" }}>
            {gallery.slice(1).map(photo => <SitePhoto key={photo.brief} photo={photo} ratio="4 / 5" sizes="33vw" />)}
          </div>
        </section>
      )}

      <section className="s-section s-tone-forest" aria-labelledby="positions">
        <div className="s-wrap" style={{ display: "grid", gap: "2rem" }}>
          <p className="s-eyebrow">{l.seasonal}</p>
          <h2 id="positions" className="s-h2">{l.positions}</h2>
          <ul className="s-numbered">
            {community.positions.map((position, i) => (
              <li key={position.title}><span className="s-index">0{i + 1}</span><h3>{position.title}</h3><p>{position.period} · {position.description}</p></li>
            ))}
          </ul>
          <Link href={applyHref} className="s-btn s-btn--primary" style={{ justifySelf: "start" }}>{l.apply} <Arrow /></Link>
        </div>
      </section>
    </>
  );
}
