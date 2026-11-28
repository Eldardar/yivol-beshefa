import type { Metadata } from "next";
import Link from "next/link";
import { CommunityMap } from "@/components/site/community-map";
import { Arrow, FieldArt, Wave } from "@/components/site/marks";
import { SitePhoto } from "@/components/site/photo";
import { siteContent } from "@/content/site";
import { sitePath } from "@/lib/hosts";

const c = siteContent("he");

export const metadata: Metadata = { title: { absolute: c.home.meta.title }, description: c.home.meta.description, alternates: { canonical: "/" } };

// The homepage is one narrative: the land → the disconnect → the alternative → the people → the invitation.
export default function SiteHome() {
  const h = c.home;
  const lead = c.journal.find(entry => !entry.placeholder);
  const more = c.journal.filter(entry => entry !== lead).slice(0, 2);

  return (
    <>
      {/* 1. Hero: the land */}
      <section className="s-hero s-tone-deep" aria-labelledby="hero-title">
        <div className="s-hero__art"><FieldArt /></div>
        <div className="s-hero__shade" />
        <div className="s-wrap s-hero__content">
          <p className="s-eyebrow s-hero__fade">{h.hero.eyebrow}</p>
          <h1 id="hero-title" className="s-display" style={{ marginBlockStart: "1.25rem" }}>
            {h.hero.lines.map((line, i) => <span key={line} className="s-hero__line" style={i === 1 ? { color: "var(--s-harvest)" } : undefined}>{line}</span>)}
          </h1>
          <div className="s-hero__meta s-hero__fade">
            <p className="s-lede" style={{ maxWidth: "34ch", color: "rgba(244,239,223,0.86)" }}>{h.hero.lede}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
              <Link href={sitePath("/join")} className="s-btn s-btn--primary">{h.hero.primary} <Arrow /></Link>
              <Link href={sitePath("/farmers")} className="s-btn s-btn--ghost">{h.hero.secondary}</Link>
            </div>
          </div>
          <p className="s-scroll-cue s-hero__fade" style={{ marginBlockStart: "2.5rem" }}><span aria-hidden="true" />{h.hero.scroll}</p>
        </div>
      </section>

      {/* 2. The disconnect */}
      <section className="s-section" aria-labelledby="disconnect-title">
        <div className="s-wrap s-grid">
          <p className="s-eyebrow" style={{ gridColumn: "1 / -1" }}>{h.disconnect.eyebrow}</p>
          <h2 id="disconnect-title" className="s-statement s-reveal" style={{ gridColumn: "1 / -1", marginBlockStart: "1.5rem", maxWidth: "18ch" }}>
            {h.disconnect.statement} <em>{h.disconnect.emphasis}</em>
          </h2>
          <div className="s-reveal" style={{ gridColumn: "1 / -1", display: "grid", gap: "2rem", marginBlockStart: "clamp(2rem, 5vw, 4rem)" }}>
            <div style={{ display: "grid", gap: "clamp(1.5rem, 4vw, 4rem)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))" }}>
              <p className="s-body" style={{ fontSize: "1.1875rem" }}>{h.disconnect.body}</p>
              <p style={{ fontSize: "1.1875rem", fontWeight: 600, maxWidth: "40ch" }}>{h.disconnect.answer}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Communities */}
      <section className="s-section s-tone-cream" aria-labelledby="communities-title" style={{ paddingBlockStart: 0 }}>
        <div style={{ "--s-wave-color": "var(--s-cream-light)", background: "var(--s-cream)" } as React.CSSProperties}><Wave flip /></div>
        <div className="s-wrap s-split" style={{ marginBlockStart: "clamp(1rem, 4vw, 3rem)" }}>
          <div className="s-split__media s-parallax s-unveil">
            <SitePhoto photo={{ alt: "קהילה עובדת יחד במטע", brief: "אנשים עובדים יחד בין שורות מטע או כרם, צילום רחב, אור של שעת זהב", tone: "olive" }} ratio="5 / 4" sizes="(min-width: 900px) 58vw, 100vw" />
          </div>
          <div className="s-split__text s-reveal" style={{ display: "grid", gap: "1.5rem" }}>
            <p className="s-eyebrow">{h.communities.eyebrow}</p>
            <h2 id="communities-title" className="s-h2">{h.communities.title}</h2>
            <p className="s-body">{h.communities.body}</p>
            <ul className="s-chips">{h.communities.points.map(point => <li key={point} className="s-chip">{point}</li>)}</ul>
            <Link href={sitePath("/communities")} className="s-link">{h.communities.link} <Arrow /></Link>
          </div>
        </div>
      </section>

      {/* 4. People · land · technology */}
      <section className="s-section s-tone-forest" aria-labelledby="triad-title">
        <div className="s-wrap">
          <p className="s-eyebrow">{h.triad.eyebrow}</p>
          <h2 id="triad-title" className="s-h2 s-reveal" style={{ marginBlockStart: "1.25rem", maxWidth: "16ch" }}>{h.triad.title}</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 18rem), 1fr))", marginBlockStart: "clamp(2.5rem, 6vw, 5rem)", borderBlockStart: "1px solid var(--s-line)" }}>
            {h.triad.items.map((item, i) => (
              <div key={item.word} className="s-reveal" style={{ paddingBlock: "2rem", paddingInlineEnd: "2rem", display: "grid", gap: "1rem", alignContent: "start" }}>
                <span className="s-index">0{i + 1}</span>
                <p className="s-display" style={{ fontSize: "clamp(3rem, 7vw, 5.5rem)", color: i === 2 ? "var(--s-harvest)" : undefined }}>{item.word}</p>
                <p style={{ color: "var(--s-fg-muted)", maxWidth: "32ch" }}>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Values */}
      <section className="s-section" aria-labelledby="values-title">
        <div className="s-wrap">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "end", gap: "1.5rem", marginBlockEnd: "clamp(2rem, 5vw, 3.5rem)" }}>
            <div style={{ display: "grid", gap: "1.25rem" }}>
              <p className="s-eyebrow">{h.values.eyebrow}</p>
              <h2 id="values-title" className="s-h2">{h.values.title}</h2>
            </div>
            <Link href={sitePath("/story")} className="s-link">{h.values.link} <Arrow /></Link>
          </div>
          <ol className="s-numbered">
            {c.values.map((value, i) => (
              <li key={value.title} className="s-reveal">
                <span className="s-index">{String(i + 1).padStart(2, "0")}</span>
                <h3>{value.title}</h3>
                <p>{value.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 6. Map */}
      <section className="s-section s-tone-sand" aria-labelledby="map-title">
        <div className="s-wrap" style={{ display: "grid", gap: "clamp(2rem, 5vw, 3.5rem)" }}>
          <div style={{ display: "grid", gap: "1.25rem", maxWidth: "40rem" }}>
            <p className="s-eyebrow">{h.map.eyebrow}</p>
            <h2 id="map-title" className="s-h2">{h.map.title}</h2>
            <p className="s-body">{h.map.body}</p>
          </div>
          <CommunityMap
            communities={c.communities.map(community => ({ slug: community.slug, name: community.name, tagline: community.tagline, region: community.region, coordinates: community.coordinates, placeholder: community.placeholder, href: sitePath(`/communities/${community.slug}`) }))}
            regions={c.regions}
            labels={{ empty: h.map.empty, todo: h.map.todo, noRegion: c.communitiesPage.labels.noRegion, open: c.communitiesPage.labels.open }}
          />
        </div>
      </section>

      {/* 7. From the field */}
      <section className="s-section" aria-labelledby="field-title">
        <div className="s-wrap">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "end", gap: "1.5rem", marginBlockEnd: "clamp(2rem, 5vw, 3.5rem)" }}>
            <div style={{ display: "grid", gap: "1.25rem" }}>
              <p className="s-eyebrow">{h.field.eyebrow}</p>
              <h2 id="field-title" className="s-h2">{h.field.title}</h2>
            </div>
            <Link href={sitePath("/field-journal")} className="s-link">{h.field.link} <Arrow /></Link>
          </div>
          <div className="s-grid" style={{ rowGap: "clamp(2rem, 5vw, 3rem)" }}>
            {lead && (
              <Link href={sitePath(`/field-journal/${lead.slug}`)} className="s-cardlink s-reveal" style={{ gridColumn: "1 / -1" }}>
                <div className="s-journal-lead">
                  <SitePhoto photo={lead.cover} ratio="16 / 10" sizes="(min-width: 960px) 58vw, 100vw" />
                  <div style={{ display: "grid", gap: "1rem" }}>
                    <p className="s-meta"><span>{c.journalCategories[lead.category]}</span>{lead.readingMinutes && <span>{c.journalPage.minutes(lead.readingMinutes)}</span>}</p>
                    <h3 className="s-h2">{lead.title}</h3>
                    <p className="s-body">{lead.dek}</p>
                    <span className="s-link">{c.ui.readMore} <Arrow /></span>
                  </div>
                </div>
              </Link>
            )}
            {more.map(entry => (
              <Link key={entry.slug} href={sitePath(`/field-journal/${entry.slug}`)} className="s-cardlink s-reveal" style={{ gridColumn: "span 12" }}>
                <div style={{ display: "grid", gap: "1.25rem", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr)", alignItems: "center" }}>
                  <SitePhoto photo={entry.cover} ratio="1 / 1" sizes="30vw" compact />
                  <div style={{ display: "grid", gap: "0.6rem" }}>
                    <p className="s-meta"><span>{c.journalCategories[entry.category]}</span>{entry.placeholder && <span className="s-todo">{c.journalPage.draft}</span>}</p>
                    <h3 className="s-h3">{entry.title}</h3>
                    <p className="s-body" style={{ fontSize: "1rem" }}>{entry.dek}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Experiences */}
      <section className="s-section s-tone-earth" aria-labelledby="exp-title">
        <div className="s-wrap s-split s-split--flip">
          <div className="s-split__media s-unveil">
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "1rem", alignItems: "end" }}>
              <SitePhoto photo={c.experiences[3]!.photo} ratio="3 / 4" sizes="35vw" compact />
              <SitePhoto photo={c.experiences[5]!.photo} ratio="4 / 5" sizes="30vw" compact style={{ marginBlockEnd: "3rem" }} />
            </div>
          </div>
          <div className="s-split__text s-reveal" style={{ display: "grid", gap: "1.5rem" }}>
            <p className="s-eyebrow">{h.experiences.eyebrow}</p>
            <h2 id="exp-title" className="s-h2">{h.experiences.title}</h2>
            <p className="s-body">{h.experiences.body}</p>
            <ul className="s-chips">{Object.values(c.experienceKinds).map(kind => <li key={kind} className="s-chip">{kind}</li>)}</ul>
            {c.events.length === 0 && <p style={{ fontWeight: 600 }}>{h.experiences.empty}</p>}
            <Link href={sitePath("/experiences")} className="s-link">{h.experiences.link} <Arrow /></Link>
          </div>
        </div>
      </section>

      {/* 9. Audience paths */}
      <section className="s-section" aria-labelledby="paths-title">
        <div className="s-wrap">
          <p className="s-eyebrow">{h.paths.eyebrow}</p>
          <h2 id="paths-title" className="s-h2" style={{ marginBlock: "1.25rem clamp(2rem, 5vw, 3.5rem)" }}>{h.paths.title}</h2>
          <div className="s-paths">
            {h.paths.items.map(item => (
              <Link key={item.href} href={sitePath(item.href)} className="s-path s-cardlink">
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <span className="s-link" style={{ marginBlockStart: "0.5rem" }}>{item.cta} <Arrow /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 10. Invitation */}
      <section className="s-section s-tone-forest" aria-labelledby="closing-title" style={{ textAlign: "center" }}>
        <div className="s-wrap" style={{ display: "grid", justifyItems: "center", gap: "2.5rem" }}>
          <h2 id="closing-title" className="s-quote s-reveal" style={{ maxWidth: "22ch" }}>{h.closing.line}</h2>
          <Link href={sitePath("/join")} className="s-btn s-btn--primary">{h.closing.cta} <Arrow /></Link>
        </div>
      </section>
    </>
  );
}
