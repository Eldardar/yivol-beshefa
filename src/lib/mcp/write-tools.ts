import { z } from "zod";
import { EDITABLE_FIELDS, EXPENSE_SECTION_LABEL } from "@/lib/expenses";
import { ExpenseService } from "@/lib/services/expenses";
import { ResourceService } from "@/lib/services/resources";
import { SchedulingService } from "@/lib/services/scheduling";
import { UNITS, type Unit } from "@/lib/units";
import type { Tool, ToolContext } from "@/lib/mcp/tools";

// Write tools of the admin MCP connector: add and update only. Nothing here deletes, archives, cancels or
// publishes, and nothing returns passwords, bank details or national IDs. Every write goes through the same
// service the admin pages use, so validation, permissions (active admin) and the audit log are identical.

const CREATE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const UPDATE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const ISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM");
const id = z.number().int().positive();
const str = (max: number) => z.string().max(max);
const unitJson = { type: "string", enum: UNITS };
const idJson = (description: string) => ({ type: "integer", minimum: 1, description });

// ---------- Farms ----------
const farmFields = { name: str(150), contact_person: str(150), phone: str(30), address: str(300), navigation_url: str(2000), notes: str(2000), email: str(254) };
const farmJson = {
  name: { type: "string", description: "שם החקלאי/המשק" },
  contact_person: { type: "string", description: "איש קשר" },
  phone: { type: "string" },
  address: { type: "string" },
  navigation_url: { type: "string", description: "קישור ניווט (http/https), או ריק" },
  notes: { type: "string" },
  email: { type: "string", description: "דוא״ל החקלאי לדוחות סיכום משמרת, או ריק" },
};
type FarmArgs = Partial<Record<keyof typeof farmFields, string>>;
const farmInput = (a: FarmArgs) => ({ name: a.name, contactPerson: a.contact_person, phone: a.phone, address: a.address, navigationUrl: a.navigation_url ?? "", notes: a.notes ?? "", email: a.email ?? "" });

// ---------- Plantation fields ----------
const companyRates = z.array(z.object({ unit: z.enum(UNITS), rate_nis: z.number() }).strict()).max(UNITS.length);
const fieldFields = { name: str(150), fruit_type: str(150), fruit_subtype: str(150), size: z.number().positive().nullable(), location: str(300), details: str(2000), company_rates: companyRates };
const fieldJson = {
  name: { type: "string", description: "שם החלקה" },
  fruit_type: { type: "string", description: "גידול (למשל תות)" },
  fruit_subtype: { type: "string", description: "זן" },
  size: { type: ["number", "null"], description: "גודל בדונם, או null" },
  location: { type: "string", description: "מיקום או קישור מפות" },
  details: { type: "string" },
  company_rates: { type: "array", description: "הכנסת החברה ליחידה (₪). בעדכון: מחליף את כל הרשימה", items: { type: "object", properties: { unit: unitJson, rate_nis: { type: "number", exclusiveMinimum: 0 } }, required: ["unit", "rate_nis"], additionalProperties: false } },
};
type FieldArgs = { name?: string; fruit_type?: string; fruit_subtype?: string; size?: number | null; location?: string; details?: string; company_rates?: Array<{ unit: Unit; rate_nis: number }> };
const fieldInput = (farmId: number, a: FieldArgs) => ({
  farmId, name: a.name, fruitType: a.fruit_type, fruitSubtype: a.fruit_subtype, size: a.size ?? "", location: a.location ?? "", details: a.details ?? "",
  companyRates: (a.company_rates ?? []).map(r => ({ unit: r.unit, rateNis: r.rate_nis })),
});

// ---------- Vehicles ----------
const vehicleFields = { number: str(50), name: str(150), fuel_consumption: z.number().positive().nullable(), notes: str(2000) };
const vehicleJson = {
  number: { type: "string", description: "מספר רישוי" },
  name: { type: "string" },
  fuel_consumption: { type: ["number", "null"], description: "צריכת דלק (ק״מ לליטר), או null" },
  notes: { type: "string" },
};
type VehicleArgs = { number?: string; name?: string; fuel_consumption?: number | null; notes?: string };
const vehicleInput = (a: VehicleArgs) => ({ number: a.number, name: a.name, fuelConsumption: a.fuel_consumption ?? "", notes: a.notes ?? "" });

// ---------- Workers ----------
const workerFields = { name: str(100), email: str(254), phone: str(30), national_id: str(20), notes: str(2000) };
const workerJson = {
  name: { type: "string" },
  email: { type: "string", format: "email" },
  phone: { type: "string" },
  national_id: { type: "string", description: "תעודת זהות (9 ספרות). נשמרת ואינה מוחזרת לעולם" },
  notes: { type: "string" },
};

// ---------- Shifts ----------
const goals = z.array(z.object({ unit: z.enum(UNITS), goal: z.number().nonnegative(), actual: z.number().nonnegative().nullable().optional() }).strict()).min(1).max(UNITS.length);
const shiftFields = {
  start_time: TIME, end_time: TIME, plantation_field_id: id, picker_ids: z.array(id).max(500), leader_id: id.nullable(), vehicle_ids: z.array(id).max(100),
  goals, personal_goal_units: z.array(z.enum(UNITS)).max(UNITS.length), notes: str(4000), allow_leader_conflict: z.boolean(),
};
const shiftJson = {
  start_time: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "HH:MM" },
  end_time: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "HH:MM" },
  plantation_field_id: idJson("מזהה החלקה (מ-list_resources)"),
  picker_ids: { type: "array", items: { type: "integer" }, description: "מזהי הקוטפים המשובצים (מ-list_workers). בעדכון: מחליף את כל הצוות" },
  leader_id: { type: ["integer", "null"], description: "מוביל המשמרת — חייב להיות אחד מ-picker_ids; null = ללא מוביל" },
  vehicle_ids: { type: "array", items: { type: "integer" }, description: "מזהי רכבים (מ-list_resources)" },
  goals: { type: "array", minItems: 1, description: "יעדי המשמרת, יחידה אחת לכל שורה. actual = תוצאה בפועל (אופציונלי)", items: { type: "object", properties: { unit: unitJson, goal: { type: "number", minimum: 0 }, actual: { type: ["number", "null"], minimum: 0 } }, required: ["unit", "goal"], additionalProperties: false } },
  personal_goal_units: { type: "array", items: unitJson, description: "יחידות שבהן קוטפים מציבים יעד אישי ומדווחים" },
  notes: { type: "string" },
  allow_leader_conflict: { type: "boolean", default: false, description: "לאשר שמוביל המשמרת משובץ גם במשמרת חופפת" },
};
type ShiftArgs = { start_time?: string; end_time?: string; plantation_field_id?: number; picker_ids?: number[]; leader_id?: number | null; vehicle_ids?: number[]; goals?: Array<{ unit: Unit; goal: number; actual?: number | null }>; personal_goal_units?: Unit[]; notes?: string; allow_leader_conflict?: boolean };
const shiftInput = (date: string, a: Required<Omit<ShiftArgs, "allow_leader_conflict">>) => ({
  date, startTime: a.start_time, endTime: a.end_time, plantationFieldId: a.plantation_field_id, pickerIds: a.picker_ids, leaderId: a.leader_id, vehicleIds: a.vehicle_ids,
  goals: a.goals.map(g => ({ unit: g.unit, goal: g.goal, actual: g.actual ?? ("" as const) })), personalGoalUnits: a.personal_goal_units, notes: a.notes,
});

// ---------- Expenses ----------
const expenseShape = Object.fromEntries(EDITABLE_FIELDS.map(f => [f.key, (f.kind === "number" ? z.number() : z.string().max(5000)).nullable().optional()])) as Record<string, z.ZodTypeAny>;
const expenseJson = Object.fromEntries(EDITABLE_FIELDS.map(f => [f.key, {
  type: [f.kind === "number" ? "number" : "string", "null"],
  description: f.kind === "select" ? `${f.label}: ${Object.entries(EXPENSE_SECTION_LABEL).map(([k, v]) => `${k} = ${v}`).join(", ")}` : f.kind === "date" ? `${f.label} (YYYY-MM-DD)` : f.label,
  ...(f.kind === "select" ? { enum: [...Object.keys(EXPENSE_SECTION_LABEL), null] } : {}),
}]));
const expenseKeys = EDITABLE_FIELDS.map(f => f.key);

function pick<T extends object>(row: T, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(keys.map(k => [k, (row as Record<string, unknown>)[k]]));
}
const defined = <T extends object>(obj: T) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
function notFound(what: string): never { throw new Error(`${what} לא נמצא/ה`); }

export const writeTools: Tool[] = [
  {
    name: "list_resources",
    title: "משאבים",
    description: "חקלאים (משקים) עם החלקות שלהם והכנסת החברה ליחידה בכל חלקה, ורכבים — עם המזהים הדרושים ליצירה ועדכון של משמרות, חלקות ורכבים.",
    inputSchema: { type: "object", properties: { include_inactive: { type: "boolean", default: false, description: "לכלול רשומות בארכיון" } }, additionalProperties: false },
    parse: z.object({ include_inactive: z.boolean().default(false) }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (input: { include_inactive: boolean }, { db }) => {
      const active = input.include_inactive ? "" : "WHERE active=1";
      const farms = db.prepare(`SELECT id,name,contact_person contactPerson,phone,address,navigation_link navigationUrl,notes,email,active FROM farms ${active} ORDER BY name`).all() as Array<{ id: number }>;
      const fields = db.prepare(`SELECT id,name,fruit_type fruitType,fruit_subtype fruitSubtype,size,location,details,active FROM plantation_fields WHERE farm_id=? ${input.include_inactive ? "" : "AND active=1"} ORDER BY name`);
      const rates = db.prepare("SELECT unit,rate_nis rateNis FROM field_company_rates WHERE field_id=? ORDER BY unit");
      return {
        farms: farms.map(farm => ({ ...farm, fields: (fields.all(farm.id) as Array<{ id: number }>).map(f => ({ ...f, companyRates: rates.all(f.id) })) })),
        vehicles: db.prepare(`SELECT id,number,name,fuel_consumption fuelConsumption,notes,active FROM vehicles ${active} ORDER BY name`).all(),
        units: UNITS,
      };
    },
  },
  {
    name: "create_farm",
    title: "הוספת חקלאי",
    description: "מוסיף חקלאי (משק) חדש. מחזיר את המזהה.",
    inputSchema: { type: "object", properties: farmJson, required: ["name", "contact_person", "phone", "address"], additionalProperties: false },
    parse: z.object(farmFields).partial({ navigation_url: true, notes: true, email: true }).strict(),
    annotations: CREATE,
    run: (a: FarmArgs, { db, actorId }) => ({ farmId: new ResourceService(db).createFarm(actorId, farmInput(a)) }),
  },
  {
    name: "update_farm",
    title: "עדכון חקלאי",
    description: "מעדכן פרטי חקלאי. רק השדות שנשלחו משתנים.",
    inputSchema: { type: "object", properties: { farm_id: idJson("מזהה החקלאי"), ...farmJson }, required: ["farm_id"], additionalProperties: false },
    parse: z.object({ farm_id: id, ...farmFields }).partial().required({ farm_id: true }).strict(),
    annotations: UPDATE,
    run: (a: FarmArgs & { farm_id: number }, { db, actorId }) => {
      const row = db.prepare("SELECT name,contact_person,phone,address,COALESCE(navigation_link,'') navigation_url,notes,email FROM farms WHERE id=?").get(a.farm_id) as FarmArgs | undefined;
      if (!row) notFound("החקלאי");
      new ResourceService(db).updateFarm(actorId, a.farm_id, farmInput({ ...row, ...defined(a) }));
      return { farmId: a.farm_id, updated: true };
    },
  },
  {
    name: "create_plantation_field",
    title: "הוספת חלקה",
    description: "מוסיף חלקה לחקלאי פעיל. מחזיר את המזהה, ואזהרה אם לא חולצו קואורדינטות מקישור המיקום.",
    inputSchema: { type: "object", properties: { farm_id: idJson("מזהה החקלאי"), ...fieldJson }, required: ["farm_id", "name", "fruit_type", "fruit_subtype"], additionalProperties: false },
    parse: z.object({ farm_id: id, ...fieldFields }).partial({ size: true, location: true, details: true, company_rates: true }).strict(),
    annotations: CREATE,
    run: async (a: FieldArgs & { farm_id: number }, { db, actorId }) => {
      const { id: fieldId, warning } = await new ResourceService(db).createField(actorId, fieldInput(a.farm_id, a));
      return { fieldId, ...(warning ? { warning } : {}) };
    },
  },
  {
    name: "update_plantation_field",
    title: "עדכון חלקה",
    description: "מעדכן חלקה (נשארת אצל אותו חקלאי). רק השדות שנשלחו משתנים; company_rates שנשלח מחליף את כל התעריפים.",
    inputSchema: { type: "object", properties: { field_id: idJson("מזהה החלקה"), ...fieldJson }, required: ["field_id"], additionalProperties: false },
    parse: z.object({ field_id: id, ...fieldFields }).partial().required({ field_id: true }).strict(),
    annotations: UPDATE,
    run: async (a: FieldArgs & { field_id: number }, { db, actorId }) => {
      const row = db.prepare("SELECT farm_id,name,fruit_type,fruit_subtype,size,location,details FROM plantation_fields WHERE id=?").get(a.field_id) as (FieldArgs & { farm_id: number }) | undefined;
      if (!row) notFound("החלקה");
      const company_rates = (db.prepare("SELECT unit,rate_nis FROM field_company_rates WHERE field_id=?").all(a.field_id)) as Array<{ unit: Unit; rate_nis: number }>;
      const { warning } = await new ResourceService(db).updateField(actorId, a.field_id, fieldInput(row.farm_id, { ...row, company_rates, ...defined(a) }));
      return { fieldId: a.field_id, updated: true, ...(warning ? { warning } : {}) };
    },
  },
  {
    name: "create_vehicle",
    title: "הוספת רכב",
    description: "מוסיף רכב. מחזיר את המזהה.",
    inputSchema: { type: "object", properties: vehicleJson, required: ["number", "name"], additionalProperties: false },
    parse: z.object(vehicleFields).partial({ fuel_consumption: true, notes: true }).strict(),
    annotations: CREATE,
    run: (a: VehicleArgs, { db, actorId }) => ({ vehicleId: new ResourceService(db).createVehicle(actorId, vehicleInput(a)) }),
  },
  {
    name: "update_vehicle",
    title: "עדכון רכב",
    description: "מעדכן רכב. רק השדות שנשלחו משתנים.",
    inputSchema: { type: "object", properties: { vehicle_id: idJson("מזהה הרכב"), ...vehicleJson }, required: ["vehicle_id"], additionalProperties: false },
    parse: z.object({ vehicle_id: id, ...vehicleFields }).partial().required({ vehicle_id: true }).strict(),
    annotations: UPDATE,
    run: (a: VehicleArgs & { vehicle_id: number }, { db, actorId }) => {
      const row = db.prepare("SELECT number,name,fuel_consumption,notes FROM vehicles WHERE id=?").get(a.vehicle_id) as VehicleArgs | undefined;
      if (!row) notFound("הרכב");
      new ResourceService(db).updateVehicle(actorId, a.vehicle_id, vehicleInput({ ...row, ...defined(a) }));
      return { vehicleId: a.vehicle_id, updated: true };
    },
  },
  {
    name: "create_worker",
    title: "הוספת קוטף",
    description: "מוסיף קוטף פעיל. הסיסמה הראשונית אינה מוחזרת: כדי לתת לקוטף גישה, המנהל מאפס לו סיסמה בעמוד העובדים ומוסר אותה בערוץ מאובטח.",
    inputSchema: { type: "object", properties: workerJson, required: ["name", "email", "phone", "national_id"], additionalProperties: false },
    parse: z.object(workerFields).partial({ notes: true }).strict(),
    annotations: CREATE,
    run: async (a: Partial<Record<keyof typeof workerFields, string>>, { db, actorId }) => {
      const { id: workerId } = await new ResourceService(db).createPicker(actorId, { name: a.name, email: a.email, phone: a.phone, nationalId: a.national_id, notes: a.notes ?? "" });
      return { workerId, next: "לאפס סיסמה לקוטף בעמוד העובדים כדי לקבל סיסמה ראשונית למסירה" };
    },
  },
  {
    name: "update_worker",
    title: "עדכון קוטף",
    description: "מעדכן פרטי קוטף (שם, דוא״ל, טלפון, תעודת זהות, הערות). רק השדות שנשלחו משתנים. לא משנה מצב, סיסמה או פרטי בנק.",
    inputSchema: { type: "object", properties: { worker_id: idJson("מזהה הקוטף (מ-list_workers)"), ...workerJson }, required: ["worker_id"], additionalProperties: false },
    parse: z.object({ worker_id: id, ...workerFields }).partial().required({ worker_id: true }).strict(),
    annotations: UPDATE,
    run: (a: Partial<Record<keyof typeof workerFields, string>> & { worker_id: number }, { db, actorId }) => {
      const row = db.prepare("SELECT name,email,phone,COALESCE(national_id,'') national_id,notes FROM users WHERE id=? AND role='PICKER'").get(a.worker_id) as Record<keyof typeof workerFields, string> | undefined;
      if (!row) notFound("הקוטף");
      const m = { ...row, ...defined(a) };
      new ResourceService(db).updateUser(actorId, a.worker_id, { name: m.name, email: m.email, phone: m.phone, nationalId: m.national_id, notes: m.notes });
      return { workerId: a.worker_id, updated: true };
    },
  },
  {
    name: "create_shift",
    title: "הוספת משמרת",
    description: "יוצר משמרת כטיוטה (DRAFT, לא מפורסמת לקוטפים) בתאריך אחד או בכמה תאריכים (עד 62, הכל או כלום). בודק זמינות קוטפים וחפיפות כמו בעמוד המשמרות. פרסום נעשה בעמוד המשמרות.",
    inputSchema: {
      type: "object",
      properties: { date: { type: "string", format: "date", description: "YYYY-MM-DD" }, dates: { type: "array", items: { type: "string", format: "date" }, description: "במקום date: אותה משמרת בכמה תאריכים" }, ...shiftJson },
      required: ["start_time", "end_time", "plantation_field_id", "goals"],
      additionalProperties: false,
    },
    parse: z.object({ date: ISO, dates: z.array(ISO).min(1).max(62), ...shiftFields }).partial({ date: true, dates: true, picker_ids: true, leader_id: true, vehicle_ids: true, personal_goal_units: true, notes: true, allow_leader_conflict: true }).strict()
      .refine(a => (a.date ? 1 : 0) + (a.dates ? 1 : 0) === 1, "יש לשלוח date או dates (אחד מהם)"),
    annotations: CREATE,
    run: (a: ShiftArgs & { date?: string; dates?: string[]; start_time: string; end_time: string; plantation_field_id: number; goals: NonNullable<ShiftArgs["goals"]> }, { db, actorId }) => {
      const full = { start_time: a.start_time, end_time: a.end_time, plantation_field_id: a.plantation_field_id, picker_ids: a.picker_ids ?? [], leader_id: a.leader_id ?? null, vehicle_ids: a.vehicle_ids ?? [], goals: a.goals, personal_goal_units: a.personal_goal_units ?? [], notes: a.notes ?? "" };
      const options = { allowLeaderConflict: a.allow_leader_conflict ?? false };
      const scheduling = new SchedulingService(db);
      if (a.dates) {
        const result = scheduling.createShifts(actorId, shiftInput("", full), a.dates, options);
        return { shiftIds: result.shiftIds, status: "DRAFT", warnings: result.warnings };
      }
      const result = scheduling.createShift(actorId, shiftInput(a.date!, full), options);
      return { shiftId: result.shiftId, status: "DRAFT", warnings: result.warnings };
    },
  },
  {
    name: "update_shift",
    title: "עדכון משמרת",
    description: "מעדכן משמרת (לא משמרת שבוטלה). רק השדות שנשלחו משתנים; picker_ids/vehicle_ids/goals שנשלחו מחליפים את הרשימה. בעדכון משמרת מפורסמת עתידית הקוטפים מקבלים הודעה, כמו בעמוד המשמרות. לא משנה את מצב המשמרת.",
    inputSchema: { type: "object", properties: { shift_id: idJson("מזהה המשמרת (מ-list_shifts)"), date: { type: "string", format: "date" }, ...shiftJson }, required: ["shift_id"], additionalProperties: false },
    parse: z.object({ shift_id: id, date: ISO, ...shiftFields }).partial().required({ shift_id: true }).strict(),
    annotations: UPDATE,
    run: (a: ShiftArgs & { shift_id: number; date?: string }, { db, actorId }) => {
      const row = db.prepare("SELECT date,start_time,end_time,plantation_field_id,leader_id,notes FROM shifts WHERE id=?").get(a.shift_id) as { date: string; start_time: string; end_time: string; plantation_field_id: number; leader_id: number | null; notes: string } | undefined;
      if (!row) notFound("המשמרת");
      const current = {
        start_time: row.start_time, end_time: row.end_time, plantation_field_id: row.plantation_field_id, leader_id: row.leader_id, notes: row.notes,
        picker_ids: (db.prepare("SELECT user_id FROM shift_pickers WHERE shift_id=?").all(a.shift_id) as Array<{ user_id: number }>).map(r => r.user_id),
        vehicle_ids: (db.prepare("SELECT vehicle_id FROM shift_vehicles WHERE shift_id=?").all(a.shift_id) as Array<{ vehicle_id: number }>).map(r => r.vehicle_id),
        goals: db.prepare("SELECT unit,goal,actual FROM shift_goals WHERE shift_id=? ORDER BY id").all(a.shift_id) as Array<{ unit: Unit; goal: number; actual: number | null }>,
        personal_goal_units: (db.prepare("SELECT unit FROM shift_goal_units WHERE shift_id=?").all(a.shift_id) as Array<{ unit: Unit }>).map(r => r.unit),
      };
      const { allow_leader_conflict, shift_id, date, ...changes } = a;
      // New goals without `actual` keep the result already recorded for that unit.
      if (changes.goals) changes.goals = changes.goals.map(g => g.actual !== undefined ? g : { ...g, actual: current.goals.find(c => c.unit === g.unit)?.actual ?? null });
      const result = new SchedulingService(db).updateShift(actorId, shift_id, shiftInput(date ?? row.date, { ...current, ...defined(changes) }), { allowLeaderConflict: allow_leader_conflict ?? false });
      return { shiftId: shift_id, updated: true, warnings: result.warnings };
    },
  },
  {
    name: "create_expense",
    title: "הוספת הוצאה",
    description: "מוסיף הוצאה ידנית (ללא קובץ). שנת המס נגזרת מתאריך החשבונית אם לא נשלחה. מחזיר את המזהה.",
    inputSchema: { type: "object", properties: expenseJson, additionalProperties: false },
    parse: z.object(expenseShape).strict(),
    annotations: CREATE,
    run: (a: Record<string, unknown>, { db, actorId }) => ({ expenseId: new ExpenseService(db).create(actorId, "MANUAL", a) }),
  },
  {
    name: "update_expense",
    title: "עדכון הוצאה",
    description: "מעדכן הוצאה (גם השלמת הוצאה שהחילוץ שלה נכשל — הסימון יורד). רק השדות שנשלחו משתנים; null מרוקן שדה.",
    inputSchema: { type: "object", properties: { expense_id: idJson("מזהה ההוצאה (מ-list_expenses)"), ...expenseJson }, required: ["expense_id"], additionalProperties: false },
    parse: z.object({ expense_id: id, ...expenseShape }).strict(),
    annotations: UPDATE,
    run: (a: Record<string, unknown> & { expense_id: number }, { db, actorId }) => {
      const row = db.prepare(`SELECT ${expenseKeys.join(",")} FROM expenses WHERE id=?`).get(a.expense_id) as Record<string, unknown> | undefined;
      if (!row) notFound("ההוצאה");
      const { expense_id, ...changes } = a;
      new ExpenseService(db).update(actorId, expense_id, { ...pick(row, expenseKeys), ...defined(changes) });
      return { expenseId: expense_id, updated: true };
    },
  },
];

export type { ToolContext };
