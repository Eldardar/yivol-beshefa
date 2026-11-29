import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingForm } from "@/components/site/booking-form";
import { Arrow } from "@/components/site/marks";
import { siteContent } from "@/content/site";
import { jerusalemDate } from "@/lib/dates";
import { bookingWindow } from "@/lib/guest-bookings";
import { sitePath } from "@/lib/hosts";
import { db } from "@/lib/server";
import { GuestBookingService } from "@/lib/services/guest-bookings";

export const dynamic = "force-dynamic";

const c = siteContent("he");
const b = c.bookingPage;

function load(rawId: string) {
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id > 0 ? new GuestBookingService(db()).publishedOption(id) : undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const option = load((await params).id);
  if (!option) return {};
  return { ...b.meta(option.name, option.villageName), alternates: { canonical: `/experiences/book/${option.id}` } };
}

// Booking page for one published sleeping option: dates (12 months ahead, open months only, full nights disabled) and guest details.
export default async function BookStayPage({ params }: { params: Promise<{ id: string }> }) {
  const option = load((await params).id);
  if (!option) notFound();
  const today = jerusalemDate();
  const fullNights = new GuestBookingService(db()).fullNights(option.id, option.units, today, bookingWindow(today).lastCheckOut);
  const money = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });
  const p = c.experiencesPage.stay;

  return (
    <>
      <header className="s-pagehead">
        <div className="s-wrap s-pagehead__grid">
          <div style={{ display: "grid", gap: "1.5rem" }}>
            <Link href={sitePath("/experiences#stay")} className="s-link" style={{ justifySelf: "start", fontSize: "0.9375rem" }}><span className="s-cal__prev"><Arrow /></span> {b.back}</Link>
            <p className="s-eyebrow">{option.villageName}</p>
            <h1 className="s-h1 s-hero__line">{option.name}</h1>
          </div>
          <div style={{ display: "grid", gap: "1rem" }} className="s-hero__fade">
            <p className="s-lede" style={{ whiteSpace: "pre-line" }}>{option.description}</p>
            <p className="s-stay__price"><strong>{money.format(option.pricePerPerson)}</strong> {p.perPerson}</p>
            <p className="s-meta">{option.secondNightFree && <span className="s-stay__deal">{p.secondNightFree}</span>}<span>{p.upTo(option.maxPeople)}</span></p>
          </div>
        </div>
      </header>
      <section className="s-section s-section--tight" style={{ paddingBlockStart: 0 }}>
        <div className="s-wrap">
          {option.openMonths.length === 0 ? <p className="s-body">{b.closed}</p> : (
            <BookingForm
              option={{ id: option.id, maxPeople: option.maxPeople, pricePerPerson: option.pricePerPerson, secondNightFree: option.secondNightFree, openMonths: option.openMonths }}
              today={today}
              fullNights={fullNights}
            />
          )}
        </div>
      </section>
    </>
  );
}
