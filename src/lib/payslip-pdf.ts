import path from "node:path";
import PDFDocument from "pdfkit";
import { drawRtl } from "@/lib/pdf-rtl";
import { MARITAL_LABEL } from "@/lib/payslip";
import type { PayslipDocument } from "@/lib/services/payslips";

// תלוש שכר בעמוד A4 אחד, בפריסה של התלושים שהפיק רואה החשבון: פרטי מעסיק ועובד למעלה,
// טבלת תשלומים, ניכויי חובה ורשות, סיכומים בעמודה השמאלית, ולמטה היעדרויות ונתונים מצטברים.

const FONT_DIR = path.join(process.cwd(), "src", "assets", "fonts");
const REGULAR = path.join(FONT_DIR, "Heebo_400Regular.ttf");
const BOLD = path.join(FONT_DIR, "Heebo_700Bold.ttf");

const LEFT = 28;
const RIGHT = 567;
const WIDTH = RIGHT - LEFT;
const LINE = "#444444";
const MUTED = "#555555";
const SHADE = "#f1f1f1";

const money = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = (v: number) => Math.round(v).toLocaleString("en-US");
const qty = (v: number) => (Number.isInteger(v) ? v.toFixed(2) : v.toFixed(2));
const days = (v: number) => String(Math.round(v * 1000) / 1000);
const dmy = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : "");
const periodLabel = (period: string) => `${period.slice(5, 7)}/${period.slice(0, 4)}`;

type Doc = InstanceType<typeof PDFDocument>;

function text(doc: Doc, value: string, x: number, y: number, w: number, { size = 9, bold = false, align = "right" as "right" | "left" | "center", color = "#000000" } = {}) {
  doc.font(bold ? "bold" : "regular").fontSize(size).fillColor(color);
  drawRtl(doc, value, x + 2, y, Math.max(1, w - 4), align);
}

/** תא עם כותרת קטנה למעלה וערך מתחתיה. */
function field(doc: Doc, label: string, value: string, x: number, y: number, w: number, h: number, { valueAlign = "right" as "right" | "left" | "center", bold = false } = {}) {
  doc.lineWidth(0.6).strokeColor(LINE).rect(x, y, w, h).stroke();
  text(doc, label, x, y + 1.5, w, { size: 6.5, color: MUTED, align: "center" });
  text(doc, value, x, y + h - 13, w, { size: 9.5, bold, align: valueAlign });
}

/** שורה של תאים מימין לשמאל; widths לפי הסדר מימין. */
function fieldRow(doc: Doc, cells: Array<[string, string, number]>, y: number, h: number) {
  let x = RIGHT;
  for (const [label, value, w] of cells) {
    x -= w;
    field(doc, label, value, x, y, w, h, { valueAlign: /[\u0590-\u05FF]/.test(value) ? "right" : "center" });
  }
}

type Column = { title: string; width: number; align?: "right" | "left" | "center" };

/** טבלה מימין לשמאל עם כותרות, שורות ושורת סה"כ אופציונלית. מחזירה את הגובה. */
function table(doc: Doc, x: number, y: number, columns: Column[], rows: string[][], { height, rowHeight = 13, total }: { height: number; rowHeight?: number; total?: string[] }) {
  const w = columns.reduce((s, c) => s + c.width, 0);
  doc.lineWidth(0.6).strokeColor(LINE);
  doc.rect(x, y, w, 15).fillAndStroke(SHADE, LINE);
  doc.rect(x, y, w, height).stroke();
  let cx = x + w;
  for (const c of columns) {
    cx -= c.width;
    text(doc, c.title, cx, y + 3.5, c.width, { size: 7.5, bold: true, align: "center" });
    if (cx > x) doc.moveTo(cx, y).lineTo(cx, y + height).stroke();
  }
  const maxRows = Math.floor((height - 15 - (total ? 15 : 0)) / rowHeight);
  rows.slice(0, maxRows).forEach((row, i) => {
    let rx = x + w;
    columns.forEach((c, j) => {
      rx -= c.width;
      text(doc, row[j] ?? "", rx, y + 18 + i * rowHeight, c.width, { size: 9, align: c.align ?? "right" });
    });
  });
  if (total) {
    const ty = y + height - 15;
    doc.moveTo(x, ty).lineTo(x + w, ty).stroke();
    let rx = x + w;
    columns.forEach((c, j) => {
      rx -= c.width;
      text(doc, total[j] ?? "", rx, ty + 3, c.width, { size: 9, bold: true, align: c.align ?? "right" });
    });
  }
}

function summaryBox(doc: Doc, label: string, value: string, y: number, { strong = false } = {}) {
  const w = 62;
  doc.lineWidth(strong ? 1.2 : 0.6).strokeColor(LINE).rect(LEFT, y, w, 22).stroke();
  text(doc, value, LEFT, y + 6, w, { size: 10, bold: strong, align: "center" });
  text(doc, label, LEFT + w + 2, y + 7, 70, { size: 8, bold: strong });
}

function drawPayslip(doc: Doc, d: PayslipDocument) {
  const { calc, employer, employee } = d;
  const top = 26;

  // ראש התלוש: מעסיק מימין, כותרת באמצע, תיקים משמאל
  doc.lineWidth(0.8).strokeColor(LINE).rect(RIGHT - 175, top, 175, 52).stroke();
  text(doc, "שם החברה", RIGHT - 175, top + 3, 175, { size: 7, color: MUTED });
  text(doc, employer.name || "—", RIGHT - 175, top + 14, 175, { size: 11, bold: true });
  text(doc, employer.address, RIGHT - 175, top + 32, 175, { size: 8 });

  text(doc, `תלוש משכורת לחודש ${periodLabel(calc.period)}`, LEFT + 125, top + 4, 240, { size: 15, bold: true, align: "center" });
  text(doc, employee.address ? `כתובת: ${employee.address}` : "", LEFT + 125, top + 28, 240, { size: 9, align: "center" });

  doc.rect(LEFT, top, 120, 52).stroke();
  const files: Array<[string, string]> = [["תיק ניכויים", employer.deductionsFile], ["ב.ל", employer.nationalInsuranceFile], ["מ.ה", employer.taxFile], ["מספר תאגיד", employer.corporateNumber]];
  files.filter(([, v]) => v).forEach(([label, value], i) => text(doc, `${label} ${value}`, LEFT, top + 3 + i * 12, 120, { size: 8 }));

  if (!d.issuedAt) {
    doc.save().rotate(-30, { origin: [297, 420] }).font("bold").fontSize(90).fillColor("#000000").opacity(0.06);
    drawRtl(doc, "טיוטה", 100, 380, 400, "center");
    doc.restore().opacity(1);
  }

  // פרטי העובד/ת
  const s = employee.seniority;
  fieldRow(doc, [
    ["מס' עובד", employee.employeeNumber, 55],
    ["שם עובד", employee.name, 150],
    ["תעודת זהות", employee.nationalId, 90],
    ["תחילת עבודה", dmy(employee.startDate), 70],
    ["ותק (ש/ח/י)", s ? `${s.years} / ${s.months} / ${s.days}` : "", 70],
    ["מצב משפחתי", MARITAL_LABEL[employee.maritalStatus], 50],
    ["נ. זיכוי", employee.creditPoints.toFixed(2), 54],
  ], top + 58, 30);
  const monthly = calc.earnings.length === 1 && calc.earnings[0]!.quantity === 1 && calc.info.hourlyRate !== calc.info.hourlyMinimum;
  fieldRow(doc, [
    ["תעריף", monthly ? money(calc.earnings[0]!.rate) : "", 70],
    ["תעריף יום", money(calc.info.dailyRate), 65],
    ["תעריף שעה", String(calc.info.hourlyRate), 60],
    ["ימי עבודה", `${calc.info.days}/${calc.info.days}`, 55],
    ["שעות עבודה", `${calc.info.hours}/${calc.info.hours}`, 70],
    ["בנק", employee.bank.name, 85],
    ["סניף", employee.bank.branch, 50],
    ["חשבון", employee.bank.account, 84],
  ], top + 90, 30);

  // תשלומים
  const mainTop = top + 128;
  const mainX = LEFT + 140;
  const mainW = RIGHT - mainX;
  table(doc, mainX, mainTop, [
    { title: "תאור התשלום", width: mainW - 270 },
    { title: "כמות", width: 70, align: "center" },
    { title: "תעריף", width: 100, align: "center" },
    { title: "סכום התשלום", width: 100, align: "center" },
  ], calc.earnings.map(l => [l.label, qty(l.quantity), String(l.rate), money(l.amount)]), { height: 285 });

  const infoY = mainTop + 289;
  text(doc, `אינפורמטיבי - שכר מינימום לחודש: ${money(calc.info.monthlyMinimum)}`, RIGHT - 230, infoY, 230, { size: 7.5, color: MUTED });
  text(doc, `אינפורמטיבי - שכר מינימום לשעה: ${calc.info.hourlyMinimum}`, RIGHT - 230, infoY + 11, 230, { size: 7.5, color: MUTED });
  text(doc, `ימי תקן: ${calc.info.standardDays}`, mainX, infoY, 150, { size: 7.5, color: MUTED });
  text(doc, `שעות תקן: ${calc.info.standardHours}`, mainX, infoY + 11, 150, { size: 7.5, color: MUTED });
  if (calc.info.unratedQuantities) text(doc, `${calc.info.unratedQuantities} דיווחי כמות ללא תעריף עובד לא נכללו`, mainX, infoY + 22, mainW, { size: 7.5, color: "#a00000" });

  // ניכויים
  const dedTop = infoY + 36;
  table(doc, RIGHT - 175, dedTop, [{ title: "ניכויי חובה", width: 100 }, { title: "הסכום", width: 75, align: "center" }],
    calc.mandatory.map(m => [m.label, money(m.amount)]), { height: 170, total: ['סה"כ', money(calc.mandatoryTotal)] });
  table(doc, mainX, dedTop, [{ title: "ניכויי רשות", width: mainW - 180 - 130 }, { title: "כמות", width: 50, align: "center" }, { title: "סכום", width: 80, align: "center" }],
    calc.voluntary.map(v => [v.label, String(v.quantity), money(v.amount)]), { height: 170, total: ['סה"כ', "", money(calc.voluntaryTotal)] });

  // עמודה שמאלית: נתוני מס וסיכומים
  const sideTop = mainTop;
  const cell = (label: string, value: string, x: number, y: number, w: number) => field(doc, label, value, x, y, w, 28, { valueAlign: "center" });
  cell("זיכוי אישי", whole(calc.info.personalCredit), LEFT + 68, sideTop, 66);
  cell("מס שולי %", calc.info.marginalRate.toFixed(2), LEFT, sideTop, 66);
  cell("מס הכנסה", money(calc.incomeTax), LEFT + 68, sideTop + 30, 66);
  cell("פנסיה עובד", money(calc.pensionEmployee), LEFT, sideTop + 30, 66);

  summaryBox(doc, "חייב מ.ה.", money(calc.taxable), sideTop + 70);
  summaryBox(doc, "חייב ב.ל.", money(calc.gross), sideTop + 100);
  summaryBox(doc, 'סה"כ תשלומים', money(calc.gross), sideTop + 150);
  summaryBox(doc, 'סה"כ ניכויים', money(calc.mandatoryTotal), dedTop + 10);
  summaryBox(doc, "שכר נטו", money(calc.net), dedTop + 72);
  summaryBox(doc, "נטו לתשלום", money(calc.netToPay), dedTop + 142, { strong: true });

  // הערות
  const notesY = dedTop + 176;
  text(doc, d.notes ? `הערות: ${d.notes}` : "הערות:", mainX, notesY, mainW, { size: 8.5 });

  // היעדרויות ונתונים מצטברים
  const bottomY = notesY + 30;
  const v = calc.balances.vacation;
  const k = calc.balances.sick;
  table(doc, RIGHT - 260, bottomY, [
    { title: "סוג היעדרות", width: 60 }, { title: "יתרה קודמת", width: 50, align: "center" }, { title: "צבירה", width: 50, align: "center" },
    { title: "ניצול", width: 50, align: "center" }, { title: "יתרה", width: 50, align: "center" },
  ], [
    ["חופש", days(v.previous), days(v.accrued), days(v.used), days(v.balance)],
    ["מחלה", days(k.previous), days(k.accrued), days(k.used), days(k.balance)],
  ], { height: 48 });
  text(doc, "ניהול היעדרויות", RIGHT - 260, bottomY - 11, 260, { size: 8, bold: true, align: "center" });

  const y = calc.ytd;
  table(doc, LEFT, bottomY, [
    { title: "תשלומים", width: 46, align: "center" }, { title: "חייב מ.ה.", width: 46, align: "center" }, { title: "מס הכנסה", width: 42, align: "center" },
    { title: "ביטוח לאומי", width: 46, align: "center" }, { title: "דמי בריאות", width: 46, align: "center" }, { title: "זיכוי אישי", width: 44, align: "center" },
  ], [[whole(y.gross), whole(y.taxable), whole(y.incomeTax), whole(y.nationalInsurance), whole(y.health), whole(y.personalCredit)]], { height: 48 });
  text(doc, `נתונים מצטברים (${y.months} חודשים)`, LEFT, bottomY - 11, 270, { size: 8, bold: true, align: "center" });

  const employerY = bottomY + 54;
  text(doc, `הפרשות מעסיק: ביטוח לאומי ${money(calc.employer.nationalInsurance)} · פנסיה ${money(calc.employer.pension)} · פיצויים ${money(calc.employer.severance)} · עלות מעסיק ${money(calc.employer.totalCost)}`,
    LEFT, employerY, WIDTH, { size: 7.5, color: MUTED, align: "left" });

  // תחתית
  const footY = bottomY + 74;
  doc.lineWidth(0.4).strokeColor("#999999").moveTo(LEFT, footY - 4).lineTo(RIGHT, footY - 4).stroke();
  const issued = d.issuedAt ? new Date(d.issuedAt) : null;
  const issuedDate = issued ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "numeric" }).format(issued) : "";
  text(doc, employer.preparedBy ? `בוצע ע"י: ${employer.preparedBy}` : "", RIGHT - 270, footY, 270, { size: 8.5 });
  text(doc, issued ? `בתאריך ${issuedDate}` : "טיוטה — לא הונפק", LEFT, footY, 260, { size: 8.5, align: "left" });
}

/** PDF של תלוש אחד או יותר (עמוד לכל תלוש). */
export function renderPayslipsPdf(documents: PayslipDocument[]): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 0, font: REGULAR, autoFirstPage: false, info: { Title: "תלושי שכר", Producer: "יבול בשפע" } });
  doc.registerFont("regular", REGULAR);
  doc.registerFont("bold", BOLD);
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  for (const d of documents) {
    doc.addPage({ size: "A4", margin: 0 });
    drawPayslip(doc, d);
  }
  if (!documents.length) doc.addPage({ size: "A4", margin: 0 });
  doc.end();
  return done;
}
