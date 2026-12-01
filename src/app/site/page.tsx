import type { Metadata } from "next";
import Link from "next/link";
import { Arrow, FieldArt } from "@/components/site/marks";
import { siteContent } from "@/content/site";
import { sitePath } from "@/lib/hosts";

const c = siteContent("he");

export const metadata: Metadata = { title: { absolute: c.home.meta.title }, description: c.home.meta.description, alternates: { canonical: "/" } };

// The homepage is one narrative: the land → people · land · technology → the disconnect → the alternative → the people → the invitation.
export default function SiteHome() {
  const h = c.home;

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
              <Link href={sitePath("/farmers")} className="s-btn s-btn--ghost">{h.hero.secondary}</Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. People · land · technology */}
      <section className="s-section s-tone-forest" aria-labelledby="triad-title">
        <div className="s-wrap">
          <p className="s-eyebrow">{h.triad.eyebrow}</p>
          <h2 id="triad-title" className="s-h2 s-reveal" style={{ marginBlockStart: "1.25rem", maxWidth: "16ch" }}>{h.triad.title}</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 18rem), 1fr))", marginBlockStart: "clamp(2.5rem, 6vw, 5rem)", borderBlockStart: "1px solid var(--s-line)" }}>
            {h.triad.items.map((item, i) => (
              <Link key={item.word} href={sitePath(item.href)} className="s-triad s-reveal">
                <span className="s-index">0{i + 1}</span>
                <h3 className="s-display" style={{ fontSize: "clamp(3rem, 7vw, 5.5rem)", color: i === 2 ? "var(--s-harvest)" : undefined }}>{item.word}</h3>
                <p style={{ color: "var(--s-fg-muted)", maxWidth: "32ch" }}>{item.text}</p>
                <span className="s-link">{item.cta} <Arrow /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 3. The disconnect */}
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

      {/* 4. Values */}
      <section className="s-section s-tone-sand" aria-labelledby="values-title">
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

      {/* 5. Audience paths */}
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

      {/* 6. Invitation */}
      <section className="s-section s-tone-forest" aria-labelledby="closing-title" style={{ textAlign: "center" }}>
        <div className="s-wrap" style={{ display: "grid", justifyItems: "center", gap: "2.5rem" }}>
          <h2 id="closing-title" className="s-quote s-reveal" style={{ maxWidth: "22ch" }}>{h.closing.line}</h2>
          <Link href={sitePath("/join")} className="s-btn s-btn--primary">{h.closing.cta} <Arrow /></Link>
        </div>
      </section>
    </>
  );
}
