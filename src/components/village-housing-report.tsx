"use client";
import { Fragment, useState } from "react";
import { ExportExcelButton } from "./export-excel-button";
import { ChevronDownIcon } from "./icons";
import { formatMoney } from "@/lib/format";
import { formatHebrewDate } from "@/lib/dates";
import { villageKey, type GuestNightsByVillage, type HousingNightsByVillage, type VillageHousingNight, type VillageReportRow } from "@/lib/housing-report";
import { BOOKING_STATUS_LABELS } from "@/lib/guest-bookings";
import type { GuestNight } from "@/lib/services/guest-bookings";

const NO_VILLAGE = "ללא כפר";
const villageName = (r: VillageReportRow) => r.name ?? NO_VILLAGE;

function VillageNights({ nights, guests }: { nights: VillageHousingNight[]; guests: GuestNight[] }) {
  return (
    <div className="sub-tables">
      {nights.length > 0 && <table className="table">
        <caption>עובדים</caption>
        <thead>
          <tr><th>תאריך</th><th>עובד/ת</th><th>אפשרות לינה</th><th>עלות</th></tr>
        </thead>
        <tbody>
          {nights.map((night, i) => (
            <tr key={`${night.date}-${i}`}>
              <td>{formatHebrewDate(night.date)}</td>
              <td>{night.worker}</td>
              <td>{night.sleeping_option ?? <span className="muted">לא נבחרה</span>}</td>
              <td>{night.cost === null ? <span className="muted">—</span> : formatMoney(night.cost)}</td>
            </tr>
          ))}
        </tbody>
      </table>}
      {guests.length > 0 && (
        <table className="table">
          <caption>אורחים</caption>
          <thead>
            <tr><th>תאריך</th><th>אורח/ת</th><th>אפשרות לינה</th><th>אורחים</th><th>סטטוס</th><th>הכנסה</th></tr>
          </thead>
          <tbody>
            {guests.map((night, i) => (
              <tr key={`${night.bookingId}-${night.date}-${i}`}>
                <td>{formatHebrewDate(night.date)}</td>
                <td>{night.guest}</td>
                <td>{night.optionName}</td>
                <td>{night.guests}</td>
                <td>{BOOKING_STATUS_LABELS[night.status]}</td>
                <td>{night.revenue === 0 ? <span className="muted">חינם</span> : formatMoney(night.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function VillageHousingReport({ rows, nightsByVillage, guestsByVillage, label, fileLabel }: { rows: VillageReportRow[]; nightsByVillage: HousingNightsByVillage; guestsByVillage: GuestNightsByVillage; label: string; fileLabel: string }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const totalNights = rows.reduce((sum, r) => sum + r.nights, 0);
  const totalCost = rows.reduce((sum, r) => sum + r.cost, 0);
  const unpricedNights = rows.reduce((sum, r) => sum + r.unpriced_nights, 0);
  const villageCount = rows.filter(r => r.village_id !== null).length;
  const guestNights = rows.reduce((sum, r) => sum + r.guest_nights, 0);
  const guestRevenue = rows.reduce((sum, r) => sum + r.guest_revenue, 0);

  return (
    <div className="stack">
      <div className="kpi-grid">
        <article className="kpi-card">
          <span className="kpi-label">סה&quot;כ עלות מגורים · {label}</span>
          <div className="metric">{formatMoney(totalCost)}</div>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">סה&quot;כ לילות</span>
          <div className="metric">{totalNights}</div>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">לילות אורחים</span>
          <div className="metric">{guestNights}</div>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">הכנסה מאורחים</span>
          <div className="metric">{formatMoney(guestRevenue)}</div>
        </article>
        <article className="kpi-card">
          <span className="kpi-label">כפרים עם לינה</span>
          <div className="metric">{villageCount}</div>
        </article>
      </div>

      {rows.length === 0 ? (
        <section className="card empty-state">
          <p>לא נמצאו לילות של עובדים או אורחים בכפר בטווח זה.</p>
        </section>
      ) : (
        <>
          <ExportExcelButton
            fileName={`דוח מגורים כפרים - ${fileLabel}`}
            sheets={() => [{
              name: "כפרים",
              header: ["#", "כפר", "לילות עובדים", "עובדים", "עלות כוללת", "לילות ללא אפשרות לינה", "לילות אורחים", "הזמנות אורחים", "הכנסה מאורחים"],
              rows: rows.map((r, i) => [i + 1, villageName(r), r.nights, r.workers, { money: r.cost }, r.unpriced_nights, r.guest_nights, r.guest_bookings, { money: r.guest_revenue }]),
              footer: [null, "סה\"כ", totalNights, null, { money: totalCost }, unpricedNights, guestNights, null, { money: guestRevenue }]
            }, {
              name: "פירוט לילות",
              header: ["כפר", "תאריך", "עובד/ת", "אפשרות לינה", "עלות"],
              rows: rows.flatMap(r => (nightsByVillage[villageKey(r.village_id)] ?? []).map(n => [
                villageName(r), { date: n.date }, n.worker, n.sleeping_option, n.cost === null ? null : { money: n.cost }
              ]))
            }, {
              name: "פירוט אורחים",
              header: ["כפר", "תאריך", "אורח/ת", "אפשרות לינה", "אורחים", "סטטוס", "הכנסה"],
              rows: rows.flatMap(r => (guestsByVillage[villageKey(r.village_id)] ?? []).map(n => [
                villageName(r), { date: n.date }, n.guest, n.optionName, n.guests, BOOKING_STATUS_LABELS[n.status], { money: n.revenue }
              ]))
            }]}
          />
          {unpricedNights > 0 && (
            <p className="muted">{unpricedNights} לילות נרשמו ללא אפשרות לינה ולכן אינם כלולים בעלות.</p>
          )}
          <div className="table-wrap card">
            <table className="table">
              <thead>
                <tr><th aria-hidden="true"></th><th>#</th><th>כפר</th><th>לילות עובדים</th><th>עובדים</th><th>עלות כוללת</th><th>לילות אורחים</th><th>הזמנות אורחים</th><th>הכנסה מאורחים</th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const key = villageKey(r.village_id);
                  const name = villageName(r);
                  const isOpen = expanded === key;
                  const toggle = () => setExpanded(isOpen ? null : key);
                  return (
                    <Fragment key={key}>
                      <tr className="table-row-clickable" onClick={toggle}>
                        <td>
                          <button type="button" className={`expand-btn${isOpen ? " is-open" : ""}`} aria-expanded={isOpen} aria-label={isOpen ? `סגירת הלילות ב${name}` : `פתיחת הלילות ב${name}`} onClick={e => { e.stopPropagation(); toggle(); }}>
                            <ChevronDownIcon size={28} />
                          </button>
                        </td>
                        <td>{i + 1}</td>
                        <td>
                          {r.village_id === null ? <span className="muted">{NO_VILLAGE}</span> : name}
                          {r.active === 0 && <span className="muted"> (בארכיון)</span>}
                        </td>
                        <td>
                          {r.nights}
                          {r.unpriced_nights > 0 && <span className="muted"> ({r.unpriced_nights} ללא אפשרות לינה)</span>}
                        </td>
                        <td>{r.workers}</td>
                        <td>{formatMoney(r.cost)}</td>
                        <td>{r.guest_nights}</td>
                        <td>{r.guest_bookings}</td>
                        <td>{formatMoney(r.guest_revenue)}</td>
                      </tr>
                      {isOpen && (
                        <tr className="worker-expand-row">
                          <td colSpan={9}><VillageNights nights={nightsByVillage[key] ?? []} guests={guestsByVillage[key] ?? []} /></td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr><td></td><td></td><td>סה&quot;כ</td><td>{totalNights}</td><td></td><td>{formatMoney(totalCost)}</td><td>{guestNights}</td><td></td><td>{formatMoney(guestRevenue)}</td></tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
