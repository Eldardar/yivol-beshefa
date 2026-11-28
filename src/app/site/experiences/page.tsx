import type { Metadata } from "next";
import { formResult, type FormSearchParams } from "@/components/site/form-result";
import { InquiryForm } from "@/components/site/inquiry-form";
import { PageHead } from "@/components/site/page-head";
import { SitePhoto } from "@/components/site/photo";
import { siteContent } from "@/content/site";

const c = siteContent("he");
const p = c.experiencesPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/experiences" } };

// Built to grow: events come from the content model (empty for now), and each event's `registration`
// state is where event sign-up and accommodation booking will plug in later.
export default async function ExperiencesPage({ searchParams }: { searchParams: FormSearchParams }) {
  const initial = await formResult(searchParams, "contact");
  const dateFormat = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", year: "numeric" });
  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} photo={{ alt: "ערב בקהילה", brief: "שולחן ארוך בחוץ בשקיעה, אורחים ואנשי הקהילה יחד", tone: "dusk" }} />

      <section className="s-section" aria-labelledby="kinds">
        <div className="s-wrap" style={{ display: "grid", gap: "clamp(2.5rem, 6vw, 4.5rem)" }}>
          <h2 id="kinds" className="s-h2">{p.kindsTitle}</h2>
          {c.experiences.map((experience, i) => (
            <article key={experience.kind} className={`s-split ${i % 2 ? "s-split--flip" : ""} ${i % 3 === 2 ? "s-split--wide-text" : ""}`}>
              <div className="s-split__media s-unveil"><SitePhoto photo={experience.photo} ratio={i % 3 === 1 ? "4 / 5" : "3 / 2"} sizes="(min-width: 900px) 58vw, 100vw" /></div>
              <div className="s-split__text s-reveal" style={{ display: "grid", gap: "1rem" }}>
                <p className="s-meta"><span className="s-index">{String(i + 1).padStart(2, "0")}</span><span>{c.experienceKinds[experience.kind]}</span></p>
                <h3 className="s-h2">{experience.title}</h3>
                <p className="s-body">{experience.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="s-section s-tone-earth" aria-labelledby="events">
        <div className="s-wrap s-split s-split--wide-text" style={{ alignItems: "start" }}>
          <div className="s-split__media" style={{ display: "grid", gap: "1.25rem", alignContent: "start" }}>
            <h2 id="events" className="s-h2">{p.eventsTitle}</h2>
            {c.events.length === 0 ? <p className="s-body">{p.eventsEmpty}</p> : (
              <ul className="s-numbered">
                {c.events.map(event => (
                  <li key={event.slug}>
                    <span className="s-index">{dateFormat.format(new Date(event.date))}</span>
                    <h3>{event.title}</h3>
                    <p>{event.description} · <strong>{p.registration[event.registration]}</strong></p>
                  </li>
                ))}
              </ul>
            )}
            <p className="s-hint" style={{ color: "var(--s-fg-muted)", fontSize: "0.875rem" }}>{p.bookingNote}</p>
          </div>
          <div className="s-split__text" style={{ display: "grid", gap: "1.25rem" }}>
            <h3 className="s-h3">{p.form.title}</h3>
            <p className="s-body">{p.form.body}</p>
            <div className="s-tone-cream" style={{ padding: "clamp(1.25rem, 3vw, 2rem)", borderRadius: 6 }}>
              <InquiryForm kind="contact" labels={c.forms} returnPath="/experiences" defaultTopic="guest" initial={initial} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
