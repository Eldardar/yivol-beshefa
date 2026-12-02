import type { Metadata } from "next";
import { formResult, type FormSearchParams } from "@/components/site/form-result";
import { InquiryForm } from "@/components/site/inquiry-form";
import { PageHead } from "@/components/site/page-head";
import { StayBooking, type StayVillage } from "@/components/site/stay-booking";
import { siteContent } from "@/content/site";
import { jerusalemDate } from "@/lib/dates";
import { bookingWindow } from "@/lib/guest-bookings";
import { db } from "@/lib/server";
import { GuestBookingService } from "@/lib/services/guest-bookings";

export const dynamic = "force-dynamic";

const c = siteContent("he");
const p = c.experiencesPage;

export const metadata: Metadata = { title: p.meta.title, description: p.meta.description, alternates: { canonical: "/experiences" } };

type Search = Awaited<FormSearchParams> & { stay?: string };

// Booking page for the villages open to guests: choose a sleeping option, then dates and details, all here.
// With nothing published yet, an interest form stands in.
export default async function ExperiencesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const service = new GuestBookingService(db());
  const options = service.publishedOptions();

  if (options.length === 0) {
    const initial = await formResult(searchParams, "contact");
    return (
      <>
        <PageHead eyebrow={p.eyebrow} title={p.title} lede={p.lede} />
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

  const today = jerusalemDate();
  const { lastCheckOut } = bookingWindow(today);
  const villages = new Map<number, StayVillage>();
  for (const o of options) {
    const village = villages.get(o.villageId) ?? { id: o.villageId, name: o.villageName, description: o.villageDescription, options: [] };
    village.options.push({
      id: o.id, name: o.name, description: o.description, maxPeople: o.maxPeople, pricePerPerson: o.pricePerPerson,
      secondNightFree: o.secondNightFree, openMonths: o.openMonths, fullNights: service.fullNights(o.id, o.units, today, lastCheckOut),
    });
    villages.set(o.villageId, village);
  }
  const requested = Number((await searchParams).stay);

  return (
    <>
      <PageHead eyebrow={p.eyebrow} title={p.stay.title} lede={p.stay.body} />
      <section id="stay" className="s-section s-section--tight" style={{ paddingBlockStart: 0 }}>
        <div className="s-wrap">
          <StayBooking villages={[...villages.values()]} today={today} initialId={Number.isSafeInteger(requested) && requested > 0 ? requested : undefined} />
        </div>
      </section>
    </>
  );
}
