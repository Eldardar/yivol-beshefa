import path from "node:path";
import type Database from "better-sqlite3";
import PDFDocument from "pdfkit";
import { drawRtl } from "@/lib/pdf-rtl";
import { HEBREW_MONTHS, formatHebrewDate } from "@/lib/dates";
import { hoursBetween } from "@/lib/hours";
import { UNIT_LABEL, UNITS, type Unit } from "@/lib/units";

// דוח סיכום משמרת לחקלאי: לוגו, שעות עבודה בפועל, הכמויות שסופקו במשמרת (כפי שהמנהל הזין בסיומה),
// סה"כ הכמויות שסופקו לחקלאי בחודש הקלנדרי (מכל החלקות שלו) והערות.

export type ShiftReportInput = {
  actualStartTime: string;
  actualEndTime: string;
  notes: string;
  results: Array<{ unit: Unit; result: number }>;
};

export type ShiftReportData = {
  shiftId: number;
  farmName: string;
  farmEmail: string;
  fieldName: string;
  crop: string;
  date: string;
  actualStartTime: string;
  actualEndTime: string;
  hours: number;
  delivered: Array<{ unit: Unit; quantity: number }>;
  monthLabel: string;
  monthTotals: Array<{ unit: Unit; quantity: number }>;
  monthShifts: number;
  monthFields: number;
  notes: string;
};

/** נתוני הדוח. results/שעות/הערות מגיעים מהטופס, כך שאפשר להציג תצוגה מקדימה לפני שהמשמרת נסגרה. */
export function shiftReportData(db: Database.Database, shiftId: number, input: ShiftReportInput): ShiftReportData {
  const shift = db.prepare(`SELECT s.id,s.date,pf.farm_id farmId,pf.name fieldName,pf.fruit_type fruitType,pf.fruit_subtype fruitSubtype,f.name farmName,f.email farmEmail
    FROM shifts s JOIN plantation_fields pf ON pf.id=s.plantation_field_id JOIN farms f ON f.id=pf.farm_id WHERE s.id=?`).get(shiftId) as
    { id: number; date: string; farmId: number; fieldName: string; fruitType: string; fruitSubtype: string; farmName: string; farmEmail: string } | undefined;
  if (!shift) throw new Error("המשמרת לא נמצאה");
  const month = shift.date.slice(0, 7);

  // משמרות אחרות של החקלאי שהושלמו באותו חודש, מכל החלקות; המשמרת הזו נספרת לפי מה שהוזן עכשיו
  const others = db.prepare(`SELECT sg.unit,SUM(sg.actual) quantity FROM shift_goals sg JOIN shifts s ON s.id=sg.shift_id JOIN plantation_fields pf ON pf.id=s.plantation_field_id
    WHERE pf.farm_id=? AND s.status='COMPLETED' AND substr(s.date,1,7)=? AND s.id<>? AND sg.actual IS NOT NULL GROUP BY sg.unit`).all(shift.farmId, month, shiftId) as Array<{ unit: Unit; quantity: number }>;
  const counts = db.prepare(`SELECT count(*) shifts,count(DISTINCT s.plantation_field_id) fields,
      SUM(s.plantation_field_id=(SELECT plantation_field_id FROM shifts WHERE id=?)) sameField
    FROM shifts s JOIN plantation_fields pf ON pf.id=s.plantation_field_id WHERE pf.farm_id=? AND s.status='COMPLETED' AND substr(s.date,1,7)=? AND s.id<>?`)
    .get(shiftId, shift.farmId, month, shiftId) as { shifts: number; fields: number; sameField: number | null };

  const totals = new Map<Unit, number>();
  for (const row of others) totals.set(row.unit, (totals.get(row.unit) ?? 0) + row.quantity);
  for (const r of input.results) totals.set(r.unit, (totals.get(r.unit) ?? 0) + r.result);

  const delivered = UNITS.flatMap(unit => {
    const r = input.results.find(x => x.unit === unit);
    return r ? [{ unit, quantity: r.result }] : [];
  });
  const crop = [shift.fruitType, shift.fruitSubtype].filter(Boolean).join(" · ");

  return {
    shiftId,
    farmName: shift.farmName,
    farmEmail: shift.farmEmail,
    fieldName: shift.fieldName,
    crop,
    date: shift.date,
    actualStartTime: input.actualStartTime,
    actualEndTime: input.actualEndTime,
    hours: Math.round(hoursBetween(input.actualStartTime, input.actualEndTime) * 100) / 100,
    delivered,
    monthLabel: `${HEBREW_MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`,
    monthTotals: UNITS.filter(u => totals.has(u)).map(unit => ({ unit, quantity: totals.get(unit)! })),
    monthShifts: counts.shifts + 1,
    monthFields: counts.fields + (counts.sameField ? 0 : 1),
    notes: input.notes,
  };
}

const FONT_DIR = path.join(process.cwd(), "src", "assets", "fonts");
const REGULAR = path.join(FONT_DIR, "Heebo_400Regular.ttf");
const BOLD = path.join(FONT_DIR, "Heebo_700Bold.ttf");
const LOGO = path.join(process.cwd(), "public", "logo.png");

const LEFT = 48;
const RIGHT = 547;
const WIDTH = RIGHT - LEFT;
const ACCENT = "#2f6b3a";
const LINE = "#c9d3c4";
const MUTED = "#5b6658";
const SHADE = "#f1f5ef";

type Doc = InstanceType<typeof PDFDocument>;

const num = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const hoursText = (h: number) => {
  const whole = Math.floor(h);
  const minutes = Math.round((h - whole) * 60);
  return minutes ? `${whole}:${String(minutes).padStart(2, "0")} שעות` : `${whole} שעות`;
};

function text(doc: Doc, value: string, x: number, y: number, w: number, { size = 11, bold = false, align = "right" as "right" | "left" | "center", color = "#1d2a1b" } = {}) {
  doc.font(bold ? "bold" : "regular").fontSize(size).fillColor(color);
  drawRtl(doc, value, x, y, Math.max(1, w), align);
}

function sectionTitle(doc: Doc, title: string, y: number): number {
  text(doc, title, LEFT, y, WIDTH, { size: 13, bold: true, color: ACCENT });
  doc.lineWidth(0.8).strokeColor(ACCENT).moveTo(LEFT, y + 20).lineTo(RIGHT, y + 20).stroke();
  return y + 30;
}

/** טבלת יחידה/כמות; מחזירה את ה-y שאחריה. */
function quantityTable(doc: Doc, rows: Array<{ unit: Unit; quantity: number }>, y: number): number {
  const rowH = 22;
  const qtyW = 160;
  doc.lineWidth(0.6).strokeColor(LINE);
  doc.rect(LEFT, y, WIDTH, rowH).fillAndStroke(SHADE, LINE);
  text(doc, "יחידת מידה", LEFT + qtyW, y + 5, WIDTH - qtyW - 10, { size: 10, bold: true });
  text(doc, "כמות", LEFT, y + 5, qtyW, { size: 10, bold: true, align: "center" });
  y += rowH;
  if (!rows.length) {
    doc.rect(LEFT, y, WIDTH, rowH).stroke();
    text(doc, "—", LEFT, y + 5, WIDTH, { size: 10, color: MUTED, align: "center" });
    return y + rowH;
  }
  for (const r of rows) {
    doc.rect(LEFT, y, WIDTH, rowH).stroke();
    doc.moveTo(LEFT + qtyW, y).lineTo(LEFT + qtyW, y + rowH).stroke();
    text(doc, UNIT_LABEL[r.unit], LEFT + qtyW, y + 5, WIDTH - qtyW - 10, { size: 11 });
    text(doc, num(r.quantity), LEFT, y + 5, qtyW, { size: 11, bold: true, align: "center" });
    y += rowH;
  }
  return y;
}

/** פיצול טקסט חופשי לשורות שנכנסות ברוחב, לפי מילים ושורות שהוזנו. */
function wrap(doc: Doc, value: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of value.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && doc.widthOfString(next) > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

function drawReport(doc: Doc, d: ShiftReportData) {
  // ראש: לוגו ושם החברה מימין, כותרת הדוח משמאל
  const top = 40;
  doc.image(LOGO, RIGHT - 64, top, { width: 64, height: 64 });
  text(doc, "יבול בשפע", RIGHT - 300, top + 10, 228, { size: 20, bold: true, color: ACCENT });
  text(doc, "דוח סיכום משמרת", RIGHT - 300, top + 38, 228, { size: 13, color: MUTED });
  text(doc, formatHebrewDate(d.date), LEFT, top + 14, 200, { size: 11, align: "left" });
  text(doc, `משמרת מס' ${d.shiftId}`, LEFT, top + 32, 200, { size: 9, color: MUTED, align: "left" });
  doc.lineWidth(2).strokeColor(ACCENT).moveTo(LEFT, top + 78).lineTo(RIGHT, top + 78).stroke();

  // פרטי החקלאי והחלקה
  let y = top + 94;
  const half = WIDTH / 2;
  const info = (label: string, value: string, x: number, yy: number) => {
    text(doc, label, x, yy, half - 10, { size: 9, color: MUTED });
    text(doc, value || "—", x, yy + 13, half - 10, { size: 12, bold: true });
  };
  info("חקלאי", d.farmName, LEFT + half, y);
  info("חלקה", d.crop ? `${d.fieldName} (${d.crop})` : d.fieldName, LEFT, y);
  y += 48;

  // שעות עבודה בפועל
  y = sectionTitle(doc, "שעות עבודה בפועל", y);
  doc.lineWidth(0.6).strokeColor(LINE).rect(LEFT, y, WIDTH, 44).fillAndStroke(SHADE, LINE);
  const third = WIDTH / 3;
  const cell = (label: string, value: string, i: number) => {
    const x = RIGHT - third * (i + 1);
    text(doc, label, x, y + 6, third, { size: 9, color: MUTED, align: "center" });
    text(doc, value, x, y + 20, third, { size: 13, bold: true, align: "center" });
  };
  cell("שעת התחלה", d.actualStartTime, 0);
  cell("שעת סיום", d.actualEndTime, 1);
  cell('סה"כ', hoursText(d.hours), 2);
  y += 62;

  // כמויות שסופקו במשמרת
  y = sectionTitle(doc, "כמויות שסופקו במשמרת", y);
  y = quantityTable(doc, d.delivered, y) + 18;

  // סה"כ בחודש
  y = sectionTitle(doc, `סה"כ כמויות שסופקו ב${d.monthLabel}`, y);
  y = quantityTable(doc, d.monthTotals, y) + 6;
  const spread = `${d.monthShifts === 1 ? "משמרת אחת" : `${d.monthShifts} משמרות`}${d.monthFields > 1 ? ` ב-${d.monthFields} חלקות` : ""}, כולל משמרת זו`;
  text(doc, spread, LEFT, y, WIDTH, { size: 9, color: MUTED });
  y += 28;

  // הערות
  y = sectionTitle(doc, "הערות", y);
  doc.font("regular").fontSize(11);
  const lines = d.notes.trim() ? wrap(doc, d.notes.trim(), WIDTH - 10) : ["אין הערות"];
  const maxY = 770;
  for (const line of lines) {
    if (y > maxY) break;
    text(doc, line, LEFT, y, WIDTH, { size: 11, color: d.notes.trim() ? "#1d2a1b" : MUTED });
    y += 17;
  }

  // תחתית
  doc.lineWidth(0.4).strokeColor(LINE).moveTo(LEFT, 800).lineTo(RIGHT, 800).stroke();
  text(doc, "הופק על ידי מערכת יבול בשפע", LEFT, 806, WIDTH, { size: 8, color: MUTED, align: "center" });
}

export function renderShiftReportPdf(d: ShiftReportData): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 0, font: REGULAR, info: { Title: `דוח סיכום משמרת ${d.farmName} ${d.date}`, Producer: "יבול בשפע" } });
  doc.registerFont("regular", REGULAR);
  doc.registerFont("bold", BOLD);
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  drawReport(doc, d);
  doc.end();
  return done;
}

export function shiftReportFileName(d: ShiftReportData): string {
  return `דוח סיכום משמרת ${d.farmName} ${d.date}.pdf`;
}
