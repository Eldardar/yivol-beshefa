import type { Metadata } from "next";
import Link from "next/link";
import { Arrow } from "@/components/site/marks";
import { SitePhoto } from "@/components/site/photo";
import { siteContent } from "@/content/site";
import { sitePath } from "@/lib/hosts";

const c = siteContent("he");
const p = c.journalPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/field-journal" } };

// Magazine layout: a cover story, then a staggered three-column grid; no uniform blog cards.
export default function JournalPage() {
  const [lead, ...rest] = [...c.journal].sort((a, b) => Number(a.placeholder) - Number(b.placeholder));
  return (
    <>
      <header className="s-pagehead">
        <div className="s-wrap" style={{ display: "grid", gap: "1.5rem" }}>
          <p className="s-eyebrow">{p.eyebrow}</p>
          <h1 className="s-display s-hero__line" style={{ fontSize: "clamp(3.25rem, 11vw, 9.5rem)" }}>{p.title}</h1>
          <p className="s-lede s-hero__fade">{p.lede}</p>
          <ul className="s-chips" aria-label="נושאים">{Object.values(c.journalCategories).map(cat => <li key={cat} className="s-chip">{cat}</li>)}</ul>
        </div>
      </header>

      {lead && (
        <section className="s-section s-section--tight" aria-label={lead.title} style={{ paddingBlockStart: 0 }}>
          <div className="s-wrap">
            <Link href={sitePath(`/field-journal/${lead.slug}`)} className="s-cardlink s-journal-lead" style={{ borderBlockStart: "1px solid var(--s-line)", paddingBlockStart: "2rem" }}>
              <SitePhoto photo={lead.cover} ratio="16 / 10" sizes="(min-width: 960px) 58vw, 100vw" priority />
              <div style={{ display: "grid", gap: "1rem" }}>
                <p className="s-meta"><span>{c.journalCategories[lead.category]}</span>{lead.author && <span>{lead.author}</span>}{lead.readingMinutes && <span>{p.minutes(lead.readingMinutes)}</span>}</p>
                <h2 className="s-h1" style={{ fontSize: "clamp(2.25rem, 5vw, 4.25rem)" }}>{lead.title}</h2>
                <p className="s-lede">{lead.dek}</p>
                <span className="s-link">{c.ui.readMore} <Arrow /></span>
              </div>
            </Link>
          </div>
        </section>
      )}

      <section className="s-section" aria-label={p.more}>
        <div className="s-wrap s-journal-grid">
          {rest.map(entry => (
            <Link key={entry.slug} href={sitePath(`/field-journal/${entry.slug}`)} className="s-cardlink s-reveal">
              <SitePhoto photo={entry.cover} ratio="4 / 5" sizes="(min-width: 1100px) 30vw, (min-width: 700px) 45vw, 100vw" compact />
              <p className="s-meta"><span>{c.journalCategories[entry.category]}</span>{entry.placeholder && <span className="s-todo">{p.draft}</span>}</p>
              <h3 className="s-h3">{entry.title}</h3>
              <p className="s-body" style={{ fontSize: "1rem" }}>{entry.dek}</p>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
