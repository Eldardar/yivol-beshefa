"use client";
import { useId, useState } from "react";
import { siteContent } from "@/content/site";
import { BookingForm, type BookingOptionView } from "./booking-form";

export type StayChoice = BookingOptionView & { name: string; description: string; fullNights: string[] };
export type StayVillage = { id: number; name: string; description: string; options: StayChoice[] };

const content = siteContent("he");
const stay = content.experiencesPage.stay;
const money = new Intl.NumberFormat("he-IL", { style: "currency", currency: "ILS", maximumFractionDigits: 0 });

/** Booking on one page: pick a sleeping option (grouped by village), then dates and guest details in the form below. */
export function StayBooking({ villages, today, initialId }: { villages: StayVillage[]; today: string; initialId?: number }) {
  const id = useId();
  const all = villages.flatMap(v => v.options.map(o => ({ ...o, villageName: v.name })));
  const [selectedId, setSelectedId] = useState<number | null>(all.some(o => o.id === initialId) ? initialId! : all.length === 1 ? all[0]!.id : null);
  const selected = all.find(o => o.id === selectedId);

  function choose(optionId: number) {
    setSelectedId(optionId);
    requestAnimationFrame(() => document.getElementById(`${id}-form`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <div style={{ display: "grid", gap: "clamp(2.5rem, 6vw, 4rem)" }}>
      <fieldset className="s-stay-pick">
        <legend className="s-h3">{stay.chooseTitle}</legend>
        {villages.map(village => (
          <div key={village.id} className="s-stay-pick__village">
            <div style={{ display: "grid", gap: "0.5rem", maxWidth: "46rem" }}>
              <h2 className="s-h2" style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)" }}>{village.name}</h2>
              {village.description && <p className="s-body" style={{ color: "var(--s-fg-muted)" }}>{village.description}</p>}
            </div>
            <ul className="s-stays">
              {village.options.map(option => (
                <li key={option.id}>
                  <label className={`s-stay s-stay--pick${option.id === selectedId ? " is-selected" : ""}`}>
                    <input type="radio" name={`${id}-stay`} value={option.id} checked={option.id === selectedId} onChange={() => choose(option.id)} />
                    <h3 className="s-h3">{option.name}</h3>
                    <p className="s-body">{option.description}</p>
                    <p className="s-stay__price"><strong>{money.format(option.pricePerPerson)}</strong> {stay.perPerson}</p>
                    <p className="s-meta">{option.secondNightFree && <span className="s-stay__deal">{stay.secondNightFree}</span>}<span>{stay.upTo(option.maxPeople)}</span></p>
                    <span className="s-stay__choose" aria-hidden="true">{option.id === selectedId ? stay.chosen : stay.choose}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </fieldset>

      <section id={`${id}-form`} className="s-stay-form" aria-labelledby={`${id}-form-title`}>
        {selected ? (
          <>
            <div style={{ display: "grid", gap: "0.5rem" }}>
              <p className="s-eyebrow">{selected.villageName}</p>
              <h2 id={`${id}-form-title`} className="s-h2">{stay.bookingTitle(selected.name)}</h2>
            </div>
            {selected.openMonths.length === 0
              ? <p className="s-body">{content.bookingPage.closed}</p>
              : <BookingForm key={selected.id} option={selected} today={today} fullNights={selected.fullNights} />}
          </>
        ) : <p id={`${id}-form-title`} className="s-body" style={{ color: "var(--s-fg-muted)" }}>{stay.pickFirst}</p>}
      </section>
    </div>
  );
}
