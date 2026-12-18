import type Database from "better-sqlite3";
import { z } from "zod";
import { buildProfitAndLoss, classifyExpense, comparativePeriod, EXPENSE_SECTION_LABEL, expenseNetAmount, incomeByFarm, incomeTotal, statementNotes, statementRows } from "@/lib/accounting";
import { addIsoDays } from "@/lib/dates";
import { resolvePeriod, type Period } from "@/lib/period";
import { ExpenseService } from "@/lib/services/expenses";
import { GuestBookingService } from "@/lib/services/guest-bookings";
import { IncomeService } from "@/lib/services/income";
import { PayrollService } from "@/lib/services/payroll";
import { SiteInquiryService } from "@/lib/services/site-inquiries";
import { writeTools } from "@/lib/mcp/write-tools";

// Tools of the admin MCP connector (src/app/api/mcp): the read tools below, and the add/update tools in
// write-tools.ts. No tool deletes or archives anything, and none returns bank details, national IDs or
// password data. Amounts are in ILS.

/** actorId: the admin who approved the connector; writes are made and audited in their name. */
export type ToolContext = { db: Database.Database; today: string; actorId: number };
type Annotations = { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
export type Tool = { name: string; title: string; description: string; inputSchema: Record<string, unknown>; parse: z.ZodTypeAny; annotations?: Annotations; run: (input: never, ctx: ToolContext) => unknown };

const ISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

// Same period choices as the admin pages: all time, a year, a month, or a custom inclusive range.
const periodShape = {
  view: z.enum(["all", "year", "month", "custom"]).default("month"),
  year: z.number().int().min(2000).max(2100).optional(),
  month: z.number().int().min(1).max(12).optional(),
  from: ISO.optional(),
  to: ISO.optional(),
};
const periodSchema = z.object(periodShape).strict();
const periodJson = {
  view: { type: "string", enum: ["all", "year", "month", "custom"], default: "month", description: "all = כל הזמנים, year = שנה, month = חודש (ברירת מחדל: החודש הנוכחי), custom = טווח from–to" },
  year: { type: "integer", minimum: 2000, maximum: 2100, description: "שנה, עבור view=year/month (ברירת מחדל: השנה הנוכחית)" },
  month: { type: "integer", minimum: 1, maximum: 12, description: "חודש 1–12, עבור view=month" },
  from: { type: "string", format: "date", description: "תאריך התחלה YYYY-MM-DD, עבור view=custom" },
  to: { type: "string", format: "date", description: "תאריך סיום YYYY-MM-DD (כולל), עבור view=custom" },
};

function period(input: z.infer<typeof periodSchema>, today: string): Period {
  return resolvePeriod({ view: input.view, y: input.year?.toString(), m: input.month?.toString(), from: input.from, to: input.to }, today);
}
const periodInfo = (p: Period) => ({ label: p.label, start: p.range.start ?? null, endExclusive: p.range.end ?? null });

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const readTools: Tool[] = [
  {
    name: "get_overview",
    title: "סקירה",
    description: "תמונת מצב של פאנל הניהול: מה ממתין לטיפול (הרשמות, הזמנות אורחים, פניות מהאתר, הוצאות שנכשלו בחילוץ) ומשמרות היום והימים הקרובים.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    parse: z.object({}).strict(),
    run: (_: Record<string, never>, { db, today }) => {
      const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;
      return {
        today,
        pendingSignups: count("SELECT COUNT(*) n FROM users WHERE signup_pending=1"),
        pendingGuestBookings: new GuestBookingService(db).pendingCount(),
        openSiteInquiries: new SiteInquiryService(db).openCount(),
        failedExpenseExtractions: count("SELECT COUNT(*) n FROM expenses WHERE extraction_failed=1"),
        activeWorkers: count("SELECT COUNT(*) n FROM users WHERE role='PICKER' AND active=1"),
        shiftsNext7Days: shiftRows(db, { from: today, toExclusive: addIsoDays(today, 7), limit: 50 }),
      };
    },
  },
  {
    name: "get_profit_and_loss",
    title: "דוח רווח והפסד",
    description: "דוח רווח והפסד לתקופה, בדיוק כמו בעמוד 'דוח רווח והפסד': הכנסות, עלות השירותים (כולל שכר עובדים מהמשמרות), הוצאות לפי סעיף, רווח גולמי, תפעולי ולפני מס, עם השוואה לתקופה המקבילה וביאורים.",
    inputSchema: { type: "object", properties: periodJson, additionalProperties: false },
    parse: periodSchema,
    run: (input: z.infer<typeof periodSchema>, { db, today }) => {
      const p = period(input, today);
      const income = new IncomeService(db), expenses = new ExpenseService(db), payroll = new PayrollService(db);
      const build = (range: { start?: string; end?: string }) => buildProfitAndLoss(income.list(range), expenses.list(range), payroll.summary(today, range));
      const current = build(p.range), comparison = comparativePeriod(p), prior = comparison ? build(comparison.range) : null;
      return {
        period: periodInfo(p),
        comparisonPeriod: comparison?.label ?? null,
        revenue: current.revenue,
        grossProfit: current.grossProfit,
        operatingProfit: current.operatingProfit,
        profitBeforeTax: current.profitBeforeTax,
        rows: statementRows(current, prior).map(({ label, kind, current: cur, prior: old }) => ({ label, kind, current: cur, prior: old })),
        notes: statementNotes(current),
      };
    },
  },
  {
    name: "list_income",
    title: "הכנסות",
    description: "הכנסות החברה ממשמרות שנסגרו בתקופה (תוצאה סופית × הכנסת החברה ליחידה בחלקה): סה״כ, פילוח לפי חווה ופירוט משמרות.",
    inputSchema: { type: "object", properties: periodJson, additionalProperties: false },
    parse: periodSchema,
    run: (input: z.infer<typeof periodSchema>, { db, today }) => {
      const p = period(input, today), shifts = new IncomeService(db).list(p.range);
      return { period: periodInfo(p), total: incomeTotal(shifts), shiftCount: shifts.length, byFarm: incomeByFarm(shifts), shifts };
    },
  },
  {
    name: "list_expenses",
    title: "הוצאות",
    description: "הוצאות לפי תאריך החשבונית בתקופה, עם הסעיף בדוח רווח והפסד. include_failed מוסיף קבצים שנכשלו בחילוץ ומחכים להשלמה ידנית.",
    inputSchema: { type: "object", properties: { ...periodJson, include_failed: { type: "boolean", default: false } }, additionalProperties: false },
    parse: periodSchema.extend({ include_failed: z.boolean().default(false) }),
    run: (input: z.infer<typeof periodSchema> & { include_failed: boolean }, { db, today }) => {
      const p = period(input, today), service = new ExpenseService(db), rows = service.list(p.range);
      const shape = (row: (typeof rows)[number]) => ({
        id: row.id, invoiceDate: row.invoice_date, supplier: row.supplier_name, details: row.details, invoiceNumber: row.invoice_number,
        expenseType: row.expense_type, plSection: EXPENSE_SECTION_LABEL[classifyExpense(row)], sectionChosen: row.pl_section != null,
        amountBeforeVat: expenseNetAmount(row), vat: row.vat, totalIls: row.total_ils, paymentMethod: row.payment_method,
        handlingStatus: row.handling_status, reviewNotes: row.review_notes, hasFile: Boolean(row.has_file),
      });
      const net = rows.reduce((sum, row) => sum + (expenseNetAmount(row) ?? 0), 0);
      return {
        period: periodInfo(p), count: rows.length, totalBeforeVat: Math.round(net * 100) / 100, expenses: rows.map(shape),
        ...(input.include_failed ? { failedExtractions: service.listFailed().map(shape) } : {}),
      };
    },
  },
  {
    name: "list_shifts",
    title: "משמרות",
    description: "משמרות בטווח תאריכים: חווה, חלקה, גידול, שעות, ראש צוות, קוטפים משובצים ויעדים מול תוצאה. ברירת מחדל: שבוע אחורה ושבועיים קדימה.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", format: "date", description: "מתאריך YYYY-MM-DD (כולל)" },
        to: { type: "string", format: "date", description: "עד תאריך YYYY-MM-DD (כולל)" },
        status: { type: "string", enum: ["DRAFT", "PUBLISHED", "COMPLETED", "CANCELLED"] },
        limit: { type: "integer", minimum: 1, maximum: 300, default: 100 },
      },
      additionalProperties: false,
    },
    parse: z.object({ from: ISO.optional(), to: ISO.optional(), status: z.enum(["DRAFT", "PUBLISHED", "COMPLETED", "CANCELLED"]).optional(), limit: z.number().int().min(1).max(300).default(100) }).strict(),
    run: (input: { from?: string; to?: string; status?: string; limit: number }, { db, today }) => {
      const from = input.from ?? addIsoDays(today, -7), to = input.to ?? addIsoDays(today, 14);
      return { from, to, shifts: shiftRows(db, { from, toExclusive: addIsoDays(to, 1), status: input.status, limit: input.limit }) };
    },
  },
  {
    name: "list_workers",
    title: "עובדים",
    description: "רשימת הקוטפים: שם, דוא״ל, טלפון, סוג עובד (קבוע/עונתי/קהילה) ומצב. ללא פרטי בנק ותעודת זהות.",
    inputSchema: { type: "object", properties: { include_inactive: { type: "boolean", default: false } }, additionalProperties: false },
    parse: z.object({ include_inactive: z.boolean().default(false) }).strict(),
    run: (input: { include_inactive: boolean }, { db }) => ({
      workers: db.prepare(
        `SELECT id,name,email,phone,worker_category category,active,created_at createdAt FROM users
         WHERE role='PICKER' AND signup_pending=0 ${input.include_inactive ? "" : "AND active=1"} ORDER BY name`
      ).all(),
    }),
  },
  {
    name: "list_pending_signups",
    title: "הרשמות ממתינות",
    description: "חשבונות שנרשמו בעצמם וממתינים לאישור מנהל, עם מצב אימות הדוא״ל.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    parse: z.object({}).strict(),
    run: (_: Record<string, never>, { db }) => ({
      signups: (db.prepare("SELECT id,name,email,phone,created_at createdAt,email_verified_at emailVerifiedAt FROM users WHERE signup_pending=1 ORDER BY id").all() as Array<{ emailVerifiedAt: string | null }>)
        .map(row => ({ ...row, emailVerified: row.emailVerifiedAt != null })),
    }),
  },
  {
    name: "list_guest_bookings",
    title: "הזמנות אורחים",
    description: "הזמנות לינה של אורחים מהאתר הציבורי: כפר, אפשרות לינה, תאריכים, אורחים, סכום ומצב (PENDING ממתינה לתשלום, CONFIRMED, CANCELLED).",
    inputSchema: { type: "object", properties: { status: { type: "string", enum: ["PENDING", "CONFIRMED", "CANCELLED"] }, upcoming_only: { type: "boolean", default: false, description: "רק הזמנות שתאריך העזיבה שלהן עוד לא עבר" } }, additionalProperties: false },
    parse: z.object({ status: z.enum(["PENDING", "CONFIRMED", "CANCELLED"]).optional(), upcoming_only: z.boolean().default(false) }).strict(),
    run: (input: { status?: string; upcoming_only: boolean }, { db, today }) => ({
      bookings: new GuestBookingService(db).list()
        .filter(b => (!input.status || b.status === input.status) && (!input.upcoming_only || b.checkOut > today))
        .map(b => ({ id: b.id, status: b.status, village: b.villageName, option: b.optionName, checkIn: b.checkIn, checkOut: b.checkOut, nights: b.nights, paidNights: b.paidNights, guests: b.guests, pricePerPerson: b.pricePerPerson, total: b.total, name: b.name, email: b.email, phone: b.phone, notes: b.notes, createdAt: b.createdAt })),
    }),
  },
  {
    name: "list_site_inquiries",
    title: "פניות מהאתר",
    description: "פניות מטפסי האתר הציבורי (הצטרפות לקהילה, פניית חקלאי, יצירת קשר). ברירת מחדל: רק פניות שעוד לא טופלו.",
    inputSchema: { type: "object", properties: { open_only: { type: "boolean", default: true }, limit: { type: "integer", minimum: 1, maximum: 200, default: 50 } }, additionalProperties: false },
    parse: z.object({ open_only: z.boolean().default(true), limit: z.number().int().min(1).max(200).default(50) }).strict(),
    run: (input: { open_only: boolean; limit: number }, { db }) => ({
      inquiries: new SiteInquiryService(db).list(200)
        .filter(row => !input.open_only || !row.handled_at)
        .slice(0, input.limit)
        .map(({ details, handled_at, created_at, ...row }) => ({ ...row, details: JSON.parse(details) as unknown, createdAt: created_at, handledAt: handled_at })),
    }),
  },
];
const tools: Tool[] = [...readTools, ...writeTools];

function shiftRows(db: Database.Database, opts: { from: string; toExclusive: string; status?: string; limit: number }) {
  const shifts = db.prepare(
    `SELECT s.id,s.date,s.start_time startTime,s.end_time endTime,s.status,f.name farm,pf.name field,pf.fruit_type fruitType,pf.fruit_subtype fruitSubtype,
            s.plantation_field_id plantationFieldId,u.name leader,s.leader_id leaderId,s.notes
     FROM shifts s JOIN plantation_fields pf ON pf.id=s.plantation_field_id JOIN farms f ON f.id=pf.farm_id LEFT JOIN users u ON u.id=s.leader_id
     WHERE s.date>=? AND s.date<? ${opts.status ? "AND s.status=?" : ""}
     ORDER BY s.date,s.start_time,s.id LIMIT ?`
  ).all(...[opts.from, opts.toExclusive, ...(opts.status ? [opts.status] : []), opts.limit]) as Array<{ id: number }>;
  const pickers = db.prepare("SELECT u.id,u.name FROM shift_pickers sp JOIN users u ON u.id=sp.user_id WHERE sp.shift_id=? ORDER BY u.name");
  const vehicles = db.prepare("SELECT vehicle_id FROM shift_vehicles WHERE shift_id=? ORDER BY vehicle_id");
  const goals = db.prepare("SELECT unit,goal,actual FROM shift_goals WHERE shift_id=? ORDER BY id");
  const goalUnits = db.prepare("SELECT unit FROM shift_goal_units WHERE shift_id=?");
  return shifts.map(shift => {
    const team = pickers.all(shift.id) as Array<{ id: number; name: string }>;
    return {
      ...shift, pickers: team.map(p => p.name), pickerIds: team.map(p => p.id), vehicleIds: (vehicles.all(shift.id) as Array<{ vehicle_id: number }>).map(v => v.vehicle_id),
      goals: goals.all(shift.id), personalGoalUnits: (goalUnits.all(shift.id) as Array<{ unit: string }>).map(u => u.unit),
    };
  });
}

export function listTools() {
  return tools.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations: { title, ...(annotations ?? READ_ONLY) } }));
}

/** Bad arguments: reported to the client as a tool error with the message. */
export class ToolInputError extends Error {}
/** A write the business rules refused (validation, not found, conflict…): reported as a tool error with the message. */
export class ToolRefusedError extends Error {}

const issues = (error: z.ZodError) => error.issues.map(i => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");

export async function callTool(name: string, args: unknown, ctx: ToolContext): Promise<unknown> {
  const tool = tools.find(t => t.name === name);
  if (!tool) throw new ToolInputError(`Unknown tool: ${name}`);
  const parsed = tool.parse.safeParse(args ?? {});
  if (!parsed.success) throw new ToolInputError(issues(parsed.error));
  try {
    return await tool.run(parsed.data as never, ctx);
  } catch (error) {
    if (tool.annotations?.readOnlyHint !== false) throw error;
    // The services throw plain Errors with Hebrew messages meant for the admin; database errors stay generic.
    if (error instanceof z.ZodError) throw new ToolRefusedError(issues(error));
    if (error instanceof Error && error.constructor === Error) throw new ToolRefusedError(error.message);
    throw error;
  }
}
