import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { VillageService } from "@/lib/services/villages";
import { GuestBookingService } from "@/lib/services/guest-bookings";
import { addMonths, bookingTotal, bookingWindow, paidNights, stayProblem, bookingRequestSchema } from "@/lib/guest-bookings";
import { withGuests } from "@/lib/housing-report";

let db: Database.Database;
beforeEach(() => { db = createTestDb(); });
afterEach(() => db.close());

const TODAY = "2027-03-10";
const guest = { guestPublished: "1", guestDescription: "אוהל מרווח עם מזרנים", guestPrice: "100", guestUnits: "2", guestMaxPeople: "4", guestSecondNightFree: "1" };

function setup(months = ["3", "4"]) {
  const admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
  const picker = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("קוטף", "picker@example.com", "0500000001", "PICKER", "x").lastInsertRowid);
  const village = new VillageService(db).save(admin, null, { name: "כפר א", description: "", location: "", availableMonths: months, sleepingOptions: [
    { name: "אוהל", description: "", costPerDay: "50", ...guest },
    { name: "קרוואן", description: "", costPerDay: "120" },
  ] });
  const [tent, caravan] = (db.prepare("SELECT id FROM village_sleeping_options WHERE village_id=? ORDER BY id").all(village) as Array<{ id: number }>).map(r => r.id) as [number, number];
  return { admin, picker, village, tent, caravan };
}
const request = (optionId: number, checkIn: string, checkOut: string, extra: Partial<Record<string, unknown>> = {}) =>
  bookingRequestSchema.parse({ optionId, checkIn, checkOut, guests: 2, name: "דנה כהן", email: "dana@example.com", phone: "050-1234567", consent: true, ...extra });

describe("תמחור ותאריכים", () => {
  it("כל לילה שני חינם, מחיר לאדם ללילה", () => {
    expect([1, 2, 3, 4, 5].map(n => paidNights(n, true))).toEqual([1, 1, 2, 2, 3]);
    expect(paidNights(4, false)).toBe(4);
    expect(bookingTotal({ pricePerPerson: 100, guests: 3, nights: 3, secondNightFree: true })).toBe(600);
    expect(bookingTotal({ pricePerPerson: 100, guests: 3, nights: 3, secondNightFree: false })).toBe(900);
  });

  it("חלון של 12 חודשים, חודשים פתוחים ולילות תפוסים", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(bookingWindow(TODAY).lastCheckOut).toBe("2028-03-10");
    const rules = { today: TODAY, openMonths: new Set([3, 4]), fullNights: new Set(["2027-03-20"]) };
    expect(stayProblem("2027-03-12", "2027-03-14", rules)).toBeNull();
    expect(stayProblem("2027-03-09", "2027-03-11", rules)).toMatch("עברו");
    expect(stayProblem("2027-03-19", "2027-03-21", rules)).toMatch("תפוסים");
    expect(stayProblem("2027-04-29", "2027-05-02", rules)).toMatch("חודש");
    expect(stayProblem("2028-03-09", "2028-03-11", { ...rules, openMonths: new Set([3]) })).toMatch("12 חודשים");
    expect(stayProblem("2027-03-12", "2027-03-12", rules)).toMatch("אחרי");
  });
});

describe("פרסום אפשרויות לינה לאורחים", () => {
  it("שומר את שדות האורחים ומציג רק אפשרויות שפורסמו בכפר פעיל", () => {
    const x = setup();
    expect(db.prepare("SELECT guest_published,guest_price_per_person,guest_units,guest_max_people,guest_second_night_free,guest_description FROM village_sleeping_options WHERE id=?").get(x.tent))
      .toEqual({ guest_published: 1, guest_price_per_person: 100, guest_units: 2, guest_max_people: 4, guest_second_night_free: 1, guest_description: "אוהל מרווח עם מזרנים" });
    const service = new GuestBookingService(db);
    expect(service.publishedOptions().map(o => o.id)).toEqual([x.tent]);
    expect(service.publishedOptions()[0]).toMatchObject({ villageName: "כפר א", pricePerPerson: 100, units: 2, maxPeople: 4, secondNightFree: true, openMonths: [3, 4] });
    db.prepare("UPDATE villages SET active=0 WHERE id=?").run(x.village);
    expect(service.publishedOptions()).toEqual([]);
  });

  it("פרסום דורש מחיר, יחידות, מספר אורחים ותיאור; ביטול הפרסום שומר את הערכים", () => {
    const x = setup();
    const villages = new VillageService(db);
    const base = { name: "כפר א", description: "", location: "", availableMonths: ["3"] };
    expect(() => villages.save(x.admin, x.village, { ...base, sleepingOptions: [{ id: String(x.tent), name: "אוהל", description: "", costPerDay: "50", ...guest, guestPrice: "" }, { id: String(x.caravan), name: "קרוואן", description: "", costPerDay: "120" }] })).toThrow("מחיר");
    expect(() => villages.save(x.admin, x.village, { ...base, sleepingOptions: [{ id: String(x.tent), name: "אוהל", description: "", costPerDay: "50", ...guest, guestUnits: "0" }, { id: String(x.caravan), name: "קרוואן", description: "", costPerDay: "120" }] })).toThrow();
    villages.save(x.admin, x.village, { ...base, sleepingOptions: [{ id: String(x.tent), name: "אוהל", description: "", costPerDay: "50", ...guest, guestPublished: "0" }, { id: String(x.caravan), name: "קרוואן", description: "", costPerDay: "120" }] });
    expect(db.prepare("SELECT guest_published,guest_price_per_person FROM village_sleeping_options WHERE id=?").get(x.tent)).toEqual({ guest_published: 0, guest_price_per_person: 100 });
  });
});

describe("הזמנות אורחים", () => {
  it("יוצר הזמנה ממתינה לתשלום עם מחיר מחושב והתראה למנהלים", () => {
    const x = setup();
    const result = new GuestBookingService(db).create(request(x.tent, "2027-03-12", "2027-03-15"), TODAY, "hash")!;
    expect(result.booking).toMatchObject({ status: "PENDING", nights: 3, paidNights: 2, guests: 2, total: 400, villageName: "כפר א", optionName: "אוהל" });
    expect(result.recipients).toEqual([{ id: x.admin, name: "מנהל", email: "admin@example.com", push: true, emailAlerts: true }]);
    expect(db.prepare("SELECT user_id,title FROM notifications").all()).toEqual([{ user_id: x.admin, title: "הזמנת אירוח חדשה" }]);
  });

  it("לא מאפשר יותר הזמנות מהיחידות באותו לילה, וביטול משחרר את התאריכים", () => {
    const x = setup();
    const service = new GuestBookingService(db);
    service.create(request(x.tent, "2027-03-12", "2027-03-14"), TODAY, null);
    const second = service.create(request(x.tent, "2027-03-13", "2027-03-16"), TODAY, null)!;
    expect(service.fullNights(x.tent, 2, "2027-03-01", "2027-04-01")).toEqual(["2027-03-13"]);
    expect(() => service.create(request(x.tent, "2027-03-13", "2027-03-14"), TODAY, null)).toThrow("תפוסים");
    expect(service.create(request(x.tent, "2027-03-14", "2027-03-15"), TODAY, null)).toBeTruthy();
    service.setStatus(x.admin, second.booking.id, "CANCELLED");
    expect(service.create(request(x.tent, "2027-03-13", "2027-03-14"), TODAY, null)).toBeTruthy();
  });

  it("דוחה חודש סגור, תאריך שעבר, יותר אורחים מהמותר ואפשרות שלא פורסמה", () => {
    const x = setup();
    const service = new GuestBookingService(db);
    expect(() => service.create(request(x.tent, "2027-05-01", "2027-05-03"), TODAY, null)).toThrow("חודש");
    expect(() => service.create(request(x.tent, "2027-03-01", "2027-03-03"), TODAY, null)).toThrow("עברו");
    expect(() => service.create(request(x.tent, "2027-03-12", "2027-03-13", { guests: 5 }), TODAY, null)).toThrow("עד 4");
    expect(() => service.create(request(x.caravan, "2027-03-12", "2027-03-13"), TODAY, null)).toThrow("אינה זמינה");
  });

  it("מגביל את מספר ההזמנות לשעה מאותו שולח", () => {
    const x = setup(["3", "4", "5", "6", "7", "8"]);
    const service = new GuestBookingService(db);
    for (let i = 0; i < 5; i++) expect(service.create(request(x.tent, `2027-0${4 + i}-01`, `2027-0${4 + i}-02`), TODAY, "same")).toBeTruthy();
    expect(service.create(request(x.tent, "2027-03-20", "2027-03-21"), TODAY, "same")).toBeNull();
  });

  it("אישור וביטול: רק מנהל/ת, ביטול סופי", () => {
    const x = setup();
    const service = new GuestBookingService(db);
    const { booking } = service.create(request(x.tent, "2027-03-12", "2027-03-14"), TODAY, null)!;
    expect(() => service.setStatus(x.picker, booking.id, "CONFIRMED")).toThrow("אין הרשאה");
    expect(service.setStatus(x.admin, booking.id, "CONFIRMED").status).toBe("CONFIRMED");
    expect(service.setStatus(x.admin, booking.id, "CANCELLED").status).toBe("CANCELLED");
    expect(() => service.setStatus(x.admin, booking.id, "CONFIRMED")).toThrow("בוטלה");
    expect(db.prepare("SELECT action FROM audit_events WHERE entity_type='GUEST_BOOKING' ORDER BY id").all()).toEqual([{ action: "CONFIRM" }, { action: "CANCEL" }]);
  });

  it("העדפות ההתראה של המנהל/ת קובעות מי מקבל דחיפה ודוא״ל", () => {
    const x = setup();
    const service = new GuestBookingService(db);
    expect(service.alertSettings(x.admin)).toEqual({ push: true, email: true });
    service.saveAlertSettings(x.admin, { push: false, email: true });
    expect(service.adminRecipients()).toEqual([expect.objectContaining({ id: x.admin, push: false, emailAlerts: true })]);
    expect(() => service.saveAlertSettings(x.picker, { push: true, email: true })).toThrow("אין הרשאה");
  });

  it("לא ניתן למחוק אפשרות לינה עם הזמנות פעילות עתידיות", () => {
    const x = setup();
    new GuestBookingService(db).create(request(x.tent, "2099-03-12", "2099-03-14"), "2099-03-01", null);
    expect(() => new VillageService(db).save(x.admin, x.village, { name: "כפר א", description: "", location: "", availableMonths: ["3"], sleepingOptions: [{ id: String(x.caravan), name: "קרוואן", description: "", costPerDay: "120" }] })).toThrow("הזמנות אורחים");
  });

  it("לילות אורחים בדוח הכפרים: לפי אנשים, הכנסה רק על לילות בתשלום", () => {
    const x = setup();
    const service = new GuestBookingService(db);
    service.create(request(x.tent, "2027-03-30", "2027-04-02", { guests: 3 }), TODAY, null);
    const march = service.guestNights({ start: "2027-03-01", end: "2027-04-01" });
    expect(march.map(n => [n.date, n.revenue])).toEqual([["2027-03-30", 300], ["2027-03-31", 0]]);
    const { rows, guestsByVillage } = withGuests([], march);
    expect(rows).toEqual([expect.objectContaining({ village_id: x.village, name: "כפר א", nights: 0, guest_nights: 6, guest_bookings: 1, guest_revenue: 300 })]);
    expect(guestsByVillage[String(x.village)]).toHaveLength(2);
  });
});
