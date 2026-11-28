import type { Metadata } from "next";
import { formResult, type FormSearchParams } from "@/components/site/form-result";
import { InquiryForm } from "@/components/site/inquiry-form";
import { Arrow } from "@/components/site/marks";
import { PageHead } from "@/components/site/page-head";
import { SitePhoto } from "@/components/site/photo";
import { siteContent } from "@/content/site";

const c = siteContent("he");
const p = c.farmersPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/farmers" } };

// Same brand, a more business-like register: clear services, a defined process, a direct inquiry form.
export default async function FarmersPage({ searchParams }: { searchParams: FormSearchParams }) {
  const initial = await formResult(searchParams, "farmer");
  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} tone="cream">
        <a href="#inquiry" className="s-btn s-btn--dark" style={{ justifySelf: "start" }}>{p.cta} <Arrow /></a>
      </PageHead>

      <section className="s-section s-section--tight" aria-labelledby="services">
        <div className="s-wrap">
          <p id="services" className="s-eyebrow" style={{ marginBlockEnd: "2rem" }}>{p.services.eyebrow}</p>
          <ol className="s-numbered">
            {p.services.items.map((item, i) => <li key={item.title} className="s-reveal"><span className="s-index">0{i + 1}</span><h3>{item.title}</h3><p>{item.text}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="s-section s-tone-forest" aria-labelledby="approach">
        <div className="s-wrap s-split">
          <div className="s-split__media s-unveil">
            <SitePhoto photo={{ alt: "צוות בשטח עם חקלאי", brief: "החקלאי וראש הצוות מתכננים יחד בשטח, מבט על השורות", tone: "olive" }} ratio="4 / 5" sizes="(min-width: 900px) 58vw, 100vw" />
          </div>
          <div className="s-split__text" style={{ display: "grid", gap: "2rem" }}>
            <p id="approach" className="s-eyebrow">{p.approach.eyebrow}</p>
            <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "1.75rem" }}>
              {p.approach.steps.map((step, i) => (
                <li key={step.title} className="s-reveal" style={{ display: "grid", gridTemplateColumns: "3rem 1fr", gap: "1rem" }}>
                  <span className="s-index" style={{ fontSize: "1.5rem", color: "var(--s-harvest)" }}>{i + 1}</span>
                  <div style={{ display: "grid", gap: "0.35rem" }}><h3 className="s-h3">{step.title}</h3><p className="s-body">{step.text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="s-section s-section--tight" aria-label="שותפים">
        <div className="s-wrap"><span className="s-todo">{p.proofTodo}</span></div>
      </section>

      <section id="inquiry" className="s-section s-tone-sand" aria-labelledby="inquiry-title" style={{ scrollMarginBlockStart: "5rem" }}>
        <div className="s-wrap s-split s-split--wide-text" style={{ alignItems: "start" }}>
          <div className="s-split__media" style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
            <p className="s-eyebrow">{p.form.eyebrow}</p>
            <h2 id="inquiry-title" className="s-h2">{p.form.title}</h2>
            <p className="s-body">{p.form.body}</p>
          </div>
          <div className="s-split__text"><InquiryForm kind="farmer" labels={c.forms} returnPath="/farmers" initial={initial} /></div>
        </div>
      </section>
    </>
  );
}
