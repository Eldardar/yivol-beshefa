import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Arrow } from "@/components/site/marks";
import { SitePhoto } from "@/components/site/photo";
import { findJournalEntry, siteContent } from "@/content/site";
import { sitePath } from "@/lib/hosts";

const c = siteContent("he");
const p = c.journalPage;

export function generateStaticParams() {
  return c.journal.map(entry => ({ slug: entry.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const entry = findJournalEntry((await params).slug);
  if (!entry) return {};
  return {
    title: entry.title,
    description: entry.dek,
    alternates: { canonical: `/field-journal/${entry.slug}` },
    openGraph: { type: "article", title: entry.title, description: entry.dek, publishedTime: entry.date, authors: entry.author ? [entry.author] : undefined },
    robots: entry.placeholder ? { index: false } : undefined,
  };
}

export default async function JournalEntryPage({ params }: { params: Promise<{ slug: string }> }) {
  const entry = findJournalEntry((await params).slug);
  if (!entry) notFound();
  const others = c.journal.filter(other => other.slug !== entry.slug).slice(0, 3);
  const date = entry.date ? new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", year: "numeric" }).format(new Date(entry.date)) : undefined;

  return (
    <article>
      <header className="s-pagehead">
        <div className="s-wrap" style={{ display: "grid", gap: "1.5rem", maxWidth: "62rem" }}>
          <Link href={sitePath("/field-journal")} className="s-link" style={{ justifySelf: "start", fontSize: "0.9375rem" }}>{p.back}</Link>
          <p className="s-meta"><span>{c.journalCategories[entry.category]}</span>{entry.author && <span>{entry.author}</span>}{date && <time dateTime={entry.date}>{date}</time>}{entry.readingMinutes && <span>{p.minutes(entry.readingMinutes)}</span>}{entry.placeholder && <span className="s-todo">{p.draft}</span>}</p>
          <h1 className="s-h1 s-hero__line">{entry.title}</h1>
          <p className="s-lede s-hero__fade" style={{ maxWidth: "44ch" }}>{entry.dek}</p>
        </div>
        <div className="s-wrap" style={{ marginBlockStart: "clamp(2rem, 5vw, 3.5rem)" }}><SitePhoto photo={entry.cover} ratio="21 / 9" sizes="100vw" priority className="s-parallax" /></div>
      </header>

      <div className="s-wrap" style={{ paddingBlockEnd: "var(--s-section)" }}>
        <div className="s-article">
          {entry.body.length === 0 && <p className="s-todo">{p.draftBody}</p>}
          {entry.body.map((block, i) => {
            switch (block.type) {
              case "p": return <p key={i}>{block.text}</p>;
              case "h2": return <h2 key={i}>{block.text}</h2>;
              case "quote": return <blockquote key={i}>{block.text}{block.cite && <cite>{block.cite}</cite>}</blockquote>;
              case "photo": return <figure key={i} style={{ margin: "2.5rem 0" }}><SitePhoto photo={block.photo} ratio="3 / 2" sizes="44rem" />{block.caption && <figcaption className="s-caption">{block.caption}</figcaption>}</figure>;
            }
          })}
        </div>
      </div>

      <aside className="s-section s-tone-cream" aria-labelledby="more">
        <div className="s-wrap" style={{ display: "grid", gap: "2rem" }}>
          <h2 id="more" className="s-h2">{p.more}</h2>
          <div className="s-journal-grid">
            {others.map(other => (
              <Link key={other.slug} href={sitePath(`/field-journal/${other.slug}`)} className="s-cardlink">
                <SitePhoto photo={other.cover} ratio="4 / 3" sizes="33vw" compact />
                <p className="s-meta"><span>{c.journalCategories[other.category]}</span>{other.placeholder && <span className="s-todo">{p.draft}</span>}</p>
                <h3 className="s-h3">{other.title}</h3>
              </Link>
            ))}
          </div>
          <Link href={sitePath("/field-journal")} className="s-link" style={{ justifySelf: "start" }}>{p.back} <Arrow /></Link>
        </div>
      </aside>
    </article>
  );
}
