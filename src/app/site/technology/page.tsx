import type { Metadata } from "next";
import { PageHead } from "@/components/site/page-head";
import { siteContent, type InitiativeStatus } from "@/content/site";

const c = siteContent("he");
const p = c.technologyPage;
const order: InitiativeStatus[] = ["live", "pilot", "concept"];

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/technology" } };

export default function TechnologyPage() {
  const initiatives = [...c.initiatives].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} photo={{ src: "/site/technology-vineyard.webp", alt: "טאבלט בכרם שמציג את לוח הבקרה של מערכת יבול בשפע", brief: "טלפון או טאבלט עם המערכת ביד של ראש צוות, ברקע ארגזי קטיף ושורות עצים", tone: "forest" }} />

      <section className="s-section s-section--tight s-tone-deep" aria-label={p.principle}>
        <div className="s-wrap"><p className="s-statement s-reveal" style={{ maxWidth: "24ch" }}>{p.principle}</p></div>
      </section>

      <section className="s-section" aria-labelledby="initiatives">
        <div className="s-wrap" style={{ display: "grid", gap: "2rem" }}>
          <h2 id="initiatives" className="s-h2">{p.initiativesTitle}</h2>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem 1.5rem" }}>
            <p className="s-body">{p.legend}</p>
            {order.map(status => <span key={status} className={`s-status s-status--${status}`}>{c.ui.statuses[status]}</span>)}
          </div>
          <ol className="s-numbered">
            {initiatives.map((item, i) => (
              <li key={item.title} className="s-reveal">
                <span className="s-index">{String(i + 1).padStart(2, "0")}</span>
                <div style={{ display: "grid", gap: "0.6rem" }}>
                  <span className={`s-status s-status--${item.status}`}>{c.ui.statuses[item.status]}</span>
                  <h3>{item.title}</h3>
                </div>
                <div style={{ display: "grid", gap: "1rem" }}>
                  <p>{item.description}</p>
                  <ul className="s-chips">{item.points.map(point => <li key={point} className="s-chip">{point}</li>)}</ul>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
