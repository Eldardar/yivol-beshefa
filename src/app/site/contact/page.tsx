import type { Metadata } from "next";
import Link from "next/link";
import { formResult, type FormSearchParams } from "@/components/site/form-result";
import { InquiryForm } from "@/components/site/inquiry-form";
import { Arrow } from "@/components/site/marks";
import { PageHead } from "@/components/site/page-head";
import { siteContent, type ContactTopic } from "@/content/site";
import { sitePath } from "@/lib/hosts";
import { TOPICS } from "@/lib/site-inquiries";

const c = siteContent("he");
const p = c.contactPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/contact" } };

export default async function ContactPage({ searchParams }: { searchParams: FormSearchParams }) {
  const initial = await formResult(searchParams, "contact");
  const requested = (await searchParams).topic;
  const topic = TOPICS.includes(requested as ContactTopic) ? (requested as ContactTopic) : undefined;

  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} />

      <section className="s-section s-section--tight" aria-label={p.lede} style={{ paddingBlockStart: 0 }}>
        <div className="s-wrap">
          <div className="s-topics">
            {p.topics.map(item => {
              const href = "href" in item && item.href ? sitePath(item.href.split("#")[0]!) + (item.href.includes("#") ? `#${item.href.split("#")[1]}` : "") : `?topic=${item.key}#form`;
              return (
                <div key={item.key} className="s-topic">
                  <h2 className="s-h3">{item.title}</h2>
                  <p>{item.text}</p>
                  <Link href={href} className="s-link" scroll={!href.startsWith("?")}>{"cta" in item && item.cta ? item.cta : c.forms.fields.topics[item.key as ContactTopic]} <Arrow size={16} /></Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="s-section s-tone-sand" aria-labelledby="form-title">
        <div className="s-wrap s-split s-split--wide-text" style={{ alignItems: "start" }}>
          <div className="s-split__media" style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
            <h2 id="form-title" className="s-h2">{p.form.title}</h2>
            <span className="s-todo" style={{ justifySelf: "start" }}>{p.detailsTodo}</span>
          </div>
          <div className="s-split__text"><InquiryForm key={topic ?? "none"} kind="contact" labels={c.forms} returnPath="/contact" defaultTopic={topic} initial={initial} /></div>
        </div>
      </section>
    </>
  );
}
