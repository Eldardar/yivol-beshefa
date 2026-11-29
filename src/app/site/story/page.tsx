import type { Metadata } from "next";
import Link from "next/link";
import { Arrow } from "@/components/site/marks";
import { PageHead } from "@/components/site/page-head";
import { SitePhoto } from "@/components/site/photo";
import { siteContent } from "@/content/site";
import { sitePath } from "@/lib/hosts";

const c = siteContent("he");
const s = c.story;

export const metadata: Metadata = { title: s.meta.title, description: s.meta.description, alternates: { canonical: "/story" } };

export default function StoryPage() {
  return (
    <>
      <PageHead eyebrow={s.eyebrow} title={s.title} lede={s.lede} photo={{ alt: "ידיים באדמה", brief: "ידיים נוגעות באדמה או שותלות, תקריב, אור טבעי", tone: "earth" }} />

      <section className="s-section s-section--tight" aria-labelledby="origins">
        <div className="s-wrap s-split s-split--wide-text">
          <div className="s-split__media"><SitePhoto photo={{ alt: "המייסדים", brief: "צילום של המייסדים או של הצוות הראשון, בשטח ולא בסטודיו", tone: "sand" }} ratio="4 / 5" sizes="40vw" /></div>
          <div className="s-split__text" style={{ display: "grid", gap: "1.25rem" }}>
            <p id="origins" className="s-eyebrow">{s.origins.eyebrow}</p>
            <span className="s-todo">{s.origins.todo}</span>
            <p className="s-body" style={{ fontSize: "1.1875rem" }}>{s.origins.body}</p>
          </div>
        </div>
      </section>

      <section className="s-section s-tone-forest" aria-labelledby="why">
        <div className="s-wrap s-grid">
          <div style={{ gridColumn: "1 / -1", display: "grid", gap: "1.5rem", maxWidth: "52rem" }}>
            <p className="s-eyebrow">{s.why.eyebrow}</p>
            <h2 id="why" className="s-h2 s-reveal">{s.why.title}</h2>
            {s.why.paragraphs.map(p => <p key={p} className="s-body s-reveal" style={{ fontSize: "1.1875rem" }}>{p}</p>)}
          </div>
        </div>
      </section>

      <section className="s-section" aria-labelledby="how">
        <div className="s-wrap">
          <p className="s-eyebrow">{s.how.eyebrow}</p>
          <h2 id="how" className="s-h2" style={{ marginBlock: "1.25rem clamp(2rem, 5vw, 3.5rem)" }}>{s.how.title}</h2>
          <ol className="s-numbered">
            {s.how.items.map((item, i) => (
              <li key={item.title} className="s-reveal"><span className="s-index">0{i + 1}</span><h3>{item.title}</h3><p>{item.text}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="s-section s-tone-sand" aria-labelledby="values">
        <div className="s-wrap">
          <p className="s-eyebrow">{c.home.values.eyebrow}</p>
          <h2 id="values" className="s-h2" style={{ marginBlock: "1.25rem clamp(2rem, 5vw, 3.5rem)" }}>{c.home.values.title}</h2>
          <div style={{ display: "grid", gap: "clamp(2rem, 4vw, 3rem) clamp(1.5rem, 3vw, 3rem)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 19rem), 1fr))" }}>
            {c.values.map((value, i) => (
              <div key={value.title} className="s-reveal" style={{ display: "grid", gap: "0.75rem", alignContent: "start", borderBlockStart: "1px solid var(--s-line)", paddingBlockStart: "1.25rem" }}>
                <span className="s-index">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="s-h3">{value.title}</h3>
                <p className="s-body">{value.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="s-section" aria-labelledby="vision">
        <div className="s-wrap" style={{ display: "grid", gap: "2rem" }}>
          <p className="s-eyebrow">{s.vision.eyebrow}</p>
          <h2 id="vision" className="s-statement s-reveal">{s.vision.statement}</h2>
          <ul className="s-reveal" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: "0.5rem 2rem", fontFamily: "var(--s-font-display)", fontWeight: 700, fontSize: "clamp(1.5rem, 3vw, 2.5rem)", color: "var(--s-terracotta-text)" }}>
            {s.vision.list.map(item => <li key={item}>{item}</li>)}
          </ul>
        </div>
      </section>

      <section className="s-section s-section--tight s-tone-deep" aria-labelledby="principles">
        <div className="s-wrap" style={{ display: "grid", gap: "2rem" }}>
          <p id="principles" className="s-eyebrow">{s.principles.eyebrow}</p>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))", gap: "0" }}>
            {s.principles.items.map(item => <li key={item} style={{ paddingBlock: "1.1rem", borderBlockEnd: "1px solid var(--s-line)", fontFamily: "var(--s-font-display)", fontSize: "1.375rem", fontWeight: 500 }}>{item}</li>)}
          </ul>
          <Link href={sitePath("/join")} className="s-btn s-btn--primary" style={{ justifySelf: "start" }} data-wa-topic="work">{c.ui.join} <Arrow /></Link>
        </div>
      </section>
    </>
  );
}
