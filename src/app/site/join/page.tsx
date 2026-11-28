import type { Metadata } from "next";
import { formResult, type FormSearchParams } from "@/components/site/form-result";
import { InquiryForm } from "@/components/site/inquiry-form";
import { Arrow } from "@/components/site/marks";
import { SitePhoto } from "@/components/site/photo";
import { findCommunity, siteContent } from "@/content/site";

const c = siteContent("he");
const p = c.joinPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/join" } };

export default async function JoinPage({ searchParams }: { searchParams: FormSearchParams }) {
  const initial = await formResult(searchParams, "join");
  const requested = (await searchParams).community;
  const community = requested ? findCommunity(requested) : undefined;

  return (
    <>
      <section className="s-hero s-tone-deep" style={{ minBlockSize: "min(92svh, 56rem)" }} aria-labelledby="join-title">
        <div className="s-hero__art"><SitePhoto photo={{ alt: "חברי קהילה בשקיעה", brief: "חבורה הולכת יחד בסוף יום עבודה בין השורות, שקיעה, צילום מאחור", tone: "dusk" }} style={{ position: "absolute", inset: 0 }} sizes="100vw" priority compact /></div>
        <div className="s-hero__shade" />
        <div className="s-wrap s-hero__content" style={{ display: "grid", gap: "1.5rem" }}>
          <p className="s-eyebrow">{p.eyebrow}</p>
          <h1 id="join-title" className="s-h1 s-hero__line" style={{ maxWidth: "14ch" }}>{p.title}</h1>
          <p className="s-lede s-hero__fade" style={{ color: "rgba(244,239,223,0.86)" }}>{p.lede}</p>
          <a href="#apply" className="s-btn s-btn--primary s-hero__fade" style={{ justifySelf: "start" }}>{p.form.title} <Arrow /></a>
        </div>
      </section>

      <section className="s-section" aria-labelledby="for-whom">
        <div className="s-wrap s-split s-split--wide-text" style={{ alignItems: "start" }}>
          <div className="s-split__media" style={{ display: "grid", gap: "1rem" }}><p id="for-whom" className="s-eyebrow">{p.forWhom.eyebrow}</p></div>
          <ul className="s-split__text" style={{ listStyle: "none", margin: 0, padding: 0, borderBlockStart: "1px solid var(--s-line)" }}>
            {p.forWhom.items.map(item => <li key={item} className="s-reveal" style={{ paddingBlock: "1.25rem", borderBlockEnd: "1px solid var(--s-line)", fontFamily: "var(--s-font-display)", fontSize: "clamp(1.375rem, 2.6vw, 2rem)", fontWeight: 500, lineHeight: 1.3 }}>{item}</li>)}
          </ul>
        </div>
      </section>

      <section className="s-section s-section--tight s-tone-sand" aria-labelledby="steps">
        <div className="s-wrap" style={{ display: "grid", gap: "2rem" }}>
          <p id="steps" className="s-eyebrow">{p.steps.eyebrow}</p>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "2rem", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))" }}>
            {p.steps.items.map((step, i) => (
              <li key={step.title} className="s-reveal" style={{ display: "grid", gap: "0.6rem", alignContent: "start" }}>
                <span className="s-display" style={{ fontSize: "3.5rem", color: "var(--s-terracotta-text)" }}>{i + 1}</span>
                <h3 className="s-h3">{step.title}</h3>
                <p className="s-body">{step.text}</p>
              </li>
            ))}
          </ol>
          <span className="s-todo" style={{ justifySelf: "start" }}>{p.conditionsTodo}</span>
        </div>
      </section>

      <section id="apply" className="s-section" aria-labelledby="apply-title" style={{ scrollMarginBlockStart: "5rem" }}>
        <div className="s-wrap s-split s-split--wide-text" style={{ alignItems: "start" }}>
          <div className="s-split__media" style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
            <h2 id="apply-title" className="s-h2">{p.form.title}</h2>
            <p className="s-body">{p.form.body}</p>
          </div>
          <div className="s-split__text">
            <InquiryForm kind="join" labels={c.forms} returnPath="/join" initial={initial} communities={c.communities.filter(x => !x.placeholder).map(x => ({ slug: x.slug, name: x.name }))} defaultCommunity={community && !community.placeholder ? community.slug : undefined} />
          </div>
        </div>
      </section>
    </>
  );
}
