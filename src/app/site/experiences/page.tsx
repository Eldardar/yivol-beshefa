import type { Metadata } from "next";
import { formResult, type FormSearchParams } from "@/components/site/form-result";
import { InquiryForm } from "@/components/site/inquiry-form";
import { PageHead } from "@/components/site/page-head";
import Link from "next/link";
import { Arrow } from "@/components/site/marks";
import { siteContent } from "@/content/site";
import { db } from "@/lib/server";
import { sitePath } from "@/lib/hosts";
import { GuestBookingService } from "@/lib/services/guest-bookings";

const c = siteContent("he");
const p = c.experiencesPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/experiences" } };

export default async function ExperiencesPage({ searchParams }: { searchParams: FormSearchParams }) {
  const initial = await formResult(searchParams, "contact");
  const money = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });
  const stays = new GuestBookingService(db()).publishedOptions();
  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} />

      {stays.length > 0 && (
        <section className="s-section s-tone-sand" aria-labelledby="stay">
          <div className="s-wrap" style={{ display: "grid", gap: "clamp(2rem, 5vw, 3.5rem)" }}>
            <div style={{ display: "grid", gap: "1.25rem", maxWidth: "46rem" }}>
              <p className="s-eyebrow">{p.stay.eyebrow}</p>
              <h2 id="stay" className="s-h2">{p.stay.title}</h2>
              <p className="s-body">{p.stay.body}</p>
            </div>
            <ul className="s-stays">
              {stays.map(stay => (
                <li key={stay.id}>
                  <Link href={sitePath(`/experiences/book/${stay.id}`)} className="s-stay">
                    <p className="s-meta"><span>{stay.villageName}</span></p>
                    <h3 className="s-h3">{stay.name}</h3>
                    <p className="s-body">{stay.description}</p>
                    <p className="s-stay__price"><strong>{money.format(stay.pricePerPerson)}</strong> {p.stay.perPerson}</p>
                    <p className="s-meta">{stay.secondNightFree && <span className="s-stay__deal">{p.stay.secondNightFree}</span>}<span>{p.stay.upTo(stay.maxPeople)}</span></p>
                    <span className="s-link">{p.stay.book} <Arrow /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}


      <section className="s-section s-tone-earth" aria-labelledby="interest">
        <div className="s-wrap s-split s-split--wide-text" style={{ alignItems: "start" }}>
          <div className="s-split__media" style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
            <h2 id="interest" className="s-h2">{p.form.title}</h2>
            <p className="s-body">{p.form.body}</p>
          </div>
          <div className="s-split__text">
            <div className="s-tone-cream" style={{ padding: "clamp(1.25rem, 3vw, 2rem)", borderRadius: 6 }}>
              <InquiryForm kind="contact" labels={c.forms} returnPath="/experiences" defaultTopic="guest" initial={initial} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
