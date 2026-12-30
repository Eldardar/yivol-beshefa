import { z } from "zod";
import { UNITS } from "@/lib/units";

export const unitSchema = z.enum(UNITS);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "תאריך אינו תקין").refine(value=>{const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);if(!match)return false;const year=Number(match[1]!),month=Number(match[2]!),day=Number(match[3]!);const date=new Date(Date.UTC(year,month-1,day));return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;},"תאריך אינו תקין");
const id = z.coerce.number().int().positive();
const text = (max: number) => z.string().trim().min(1).max(max);
export const passwordSchema=z.string().min(8,"הסיסמה חייבת להכיל לפחות 8 תווים").max(128).regex(/[a-z]/,"נדרשת אות קטנה באנגלית").regex(/[A-Z]/,"נדרשת אות גדולה באנגלית").regex(/\d/,"נדרשת ספרה").regex(/[^A-Za-z0-9]/,"נדרש תו מיוחד");
export const israeliIdSchema=z.string().trim().regex(/^\d{9}$/,"תעודת זהות אינה תקינה").refine(value=>value.split("").reduce((sum,digit,index)=>{const product=Number(digit)*(index%2===0?1:2);return sum+(product>9?product-9:product);},0)%10===0,"תעודת זהות אינה תקינה");

export const pickerCreateSchema = z.object({
  name: text(100),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: text(30),
  nationalId: israeliIdSchema,
  notes: z.string().trim().max(2000).default("")
}).strict();
export const userUpdateSchema = z.object({
  name: text(100),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: text(30),
  nationalId: z.union([z.literal(""), israeliIdSchema]).default(""),
  notes: z.string().trim().max(2000).default("")
}).strict();
export const passwordChangeSchema=z.object({password:passwordSchema,confirmation:z.string()}).strict().refine(x=>x.password===x.confirmation,{message:"הסיסמאות אינן זהות",path:["confirmation"]});
export const forgotPasswordSchema=z.object({email:z.string().trim().toLowerCase().email().max(254)}).strict();
export const resetPasswordSchema=z.object({token:z.string().min(1).max(512),password:passwordSchema,confirmation:z.string()}).strict().refine(x=>x.password===x.confirmation,{message:"הסיסמאות אינן זהות",path:["confirmation"]});
export const changePasswordSelfSchema=z.object({currentPassword:z.string().min(1).max(128),password:passwordSchema,confirmation:z.string()}).strict().refine(x=>x.password===x.confirmation,{message:"הסיסמאות אינן זהות",path:["confirmation"]});
export const personalDetailsSchema=z.object({dateOfBirth:z.union([isoDate,z.literal("")]).default(""),favoriteFruit:z.string().trim().max(100).default("")}).strict();
const digits=(max:number,message:string)=>z.string().trim().transform(value=>value.replace(/[\s-]/g,"")).pipe(z.union([z.literal(""),z.string().regex(new RegExp(`^\\d{1,${max}}$`),message)]));
export const bankDetailsSchema=z.object({accountHolder:z.string().trim().max(100).default(""),bankNumber:digits(3,"מספר הבנק אינו תקין").default(""),bankName:z.string().trim().max(100).default(""),branchNumber:digits(4,"מספר הסניף אינו תקין").default(""),branchName:z.string().trim().max(100).default(""),accountNumber:digits(13,"מספר החשבון אינו תקין").default("")}).strict().superRefine((x,ctx)=>{const required=[x.accountHolder,x.bankNumber,x.branchNumber,x.accountNumber];if(required.some(Boolean)&&!required.every(Boolean))ctx.addIssue({code:z.ZodIssueCode.custom,message:"יש למלא את כל פרטי החשבון: בעל החשבון, בנק, סניף ומספר חשבון"});});
export const journalEntrySchema=z.object({message:text(365)}).strict();
const goalTargetsSchema=z.array(z.object({unit:unitSchema,goal:z.coerce.number().positive("היעד חייב להיות גדול מאפס").max(1_000_000_000)}).strict()).min(1,"יש להזין יעד לפחות ליחידת מידה אחת").max(UNITS.length).refine(goals=>new Set(goals.map(g=>g.unit)).size===goals.length,"כל יחידת מידה יכולה להופיע פעם אחת בלבד");
export const employeeGoalSchema=z.object({userId:id,name:z.string().trim().max(80,"שם היעד ארוך מדי").default(""),startDate:isoDate,endDate:isoDate,goals:goalTargetsSchema}).strict().refine(x=>x.endDate>=x.startDate,{message:"תאריך הסיום חייב להיות באותו יום או אחרי תאריך ההתחלה",path:["endDate"]});
export const adminGoalSchema=z.object({name:z.string().trim().max(80,"שם היעד ארוך מדי").default(""),showToWorkers:z.boolean().default(false),startDate:isoDate,endDate:isoDate,goals:z.array(z.object({unit:unitSchema,goal:z.coerce.number().positive("היעד חייב להיות גדול מאפס").max(1_000_000_000)}).strict()).min(1,"יש להזין יעד לפחות ליחידת מידה אחת").max(UNITS.length).refine(goals=>new Set(goals.map(g=>g.unit)).size===goals.length,"כל יחידת מידה יכולה להופיע פעם אחת בלבד")}).strict().refine(x=>x.endDate>=x.startDate,{message:"תאריך הסיום חייב להיות באותו יום או אחרי תאריך ההתחלה",path:["endDate"]});
export const broadcastNotificationSchema=z.object({title:text(100),body:text(1000)}).strict();
const dateTimeLocal=z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/,"מועד השליחה אינו תקין");
export const notificationTargetSchema=z.object({title:text(100),body:text(1000),userIds:z.array(id).min(1).transform(items=>[...new Set(items)]),sendAt:z.union([z.literal(""),dateTimeLocal]).default("")}).strict();

export const availabilitySchema = z.object({
  date: isoDate,
  status: z.enum(["AVAILABLE", "MAYBE", "UNAVAILABLE"]).nullable()
}).strict();
export const availabilityMonthSchema = z.object({
  entries: z.array(availabilitySchema).min(1)
}).strict();
export const adminAvailabilityUpdateSchema = z.object({
  userId: id,
  entries: z.array(availabilitySchema).min(1)
}).strict();

export const housingStatusSchema = z.object({
  date: isoDate,
  status: z.enum(["IN_VILLAGE", "MAYBE", "AWAY"]).nullable(),
  sleepingOptionId: id.nullable().optional()
}).strict();
export const housingMonthSchema = z.object({
  entries: z.array(housingStatusSchema).min(1)
}).strict();
export const adminHousingUpdateSchema = z.object({
  userId: id,
  entries: z.array(housingStatusSchema).min(1)
}).strict();
export const adminHousingNightPriceSchema = z.object({
  userId: id,
  date: isoDate,
  // null מחזיר את הלילה למחיר הרגיל של אפשרות הלינה
  price: z.coerce.number().finite().nonnegative("המחיר אינו יכול להיות שלילי").max(1_000_000).nullable()
}).strict();

const goalLineSchema = z.object({
  unit: unitSchema,
  goal: z.coerce.number().finite().nonnegative(),
  actual: z.union([z.literal(""), z.coerce.number().finite().nonnegative().max(1_000_000)]).optional()
}).strict();
const resultLineSchema = z.object({ unit: unitSchema, result: z.coerce.number().finite().nonnegative().max(1_000_000) }).strict();
const workerGoalLineSchema = z.object({ unit: unitSchema, goal: z.coerce.number().finite().positive().max(1_000_000) }).strict();
export const workerGoalSchema = z.array(workerGoalLineSchema).min(1).refine((items) => new Set(items.map((x) => x.unit)).size === items.length, "כל יחידת מידה יכולה להופיע פעם אחת ביעד האישי");
export const shiftResultSchema = z.array(resultLineSchema).min(1).refine((items) => new Set(items.map((x) => x.unit)).size === items.length, "כל יחידת מידה יכולה להופיע פעם אחת בתוצאה");
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "שעה אינה תקינה");

// מה שהמנהל מזין בסיום המשמרת מעבר לתוצאה: שעות בפועל, הערות, ושליחת דוח סיכום לחקלאי (לכתובות שנבחרו)
export const shiftFinishSchema = z.object({
  actualStartTime: timeSchema,
  actualEndTime: timeSchema,
  notes: z.string().trim().max(2000).default(""),
  sendReport: z.boolean().default(false),
  reportEmails: z.array(z.string().trim().toLowerCase().max(254).regex(EMAIL_PATTERN, "כתובת דוא״ל לא תקינה")).max(10, "ניתן לשלוח עד 10 כתובות").transform((items) => [...new Set(items)]).default([])
}).strict().refine((v) => !v.sendReport || v.reportEmails.length > 0, "יש להזין לפחות כתובת דוא״ל אחת לשליחת הדוח");
export type ShiftFinish = z.output<typeof shiftFinishSchema>;

export const shiftReportSchema = z.object({
  teamLeaderDetails: z.string().trim().max(2000)
}).strict();

export const workerHoursSchema = z.object({
  userId: id,
  startTime: timeSchema,
  endTime: timeSchema
}).strict();

export const shiftSchema = z.object({
  date: isoDate,
  startTime: timeSchema,
  endTime: timeSchema,
  plantationFieldId: id,
  pickerIds: z.array(id).transform((items) => [...new Set(items)]),
  // "none" (ללא) או null — משמרת ללא מוביל
  leaderId: z.preprocess((v) => (v === "none" || v == null ? null : v), id.nullable()),
  vehicleIds: z.array(id).transform((items) => [...new Set(items)]),
  goals: z.array(goalLineSchema).min(1).refine((items) => new Set(items.map((x) => x.unit)).size === items.length, "כל יחידת מידה יכולה להופיע פעם אחת ביעד"),
  personalGoalUnits: z.array(unitSchema).transform((items) => [...new Set(items)]).default([]),
  notes: z.string().trim().max(4000)
}).strict();

export type ShiftInput = z.input<typeof shiftSchema>;

export const farmSchema=z.object({name:text(150),contactPerson:text(150),phone:text(30),address:text(300),navigationUrl:z.union([z.literal(""),z.string().url().refine(v=>/^https?:/.test(v))]).default(""),notes:z.string().trim().max(2000).default(""),email:z.string().trim().toLowerCase().max(254).refine(v=>v===""||EMAIL_PATTERN.test(v),"כתובת דוא״ל לא תקינה").default("")}).strict();
export const plantationFieldSchema=z.object({farmId:id,name:text(150),fruitType:text(150),fruitSubtype:text(150),size:z.union([z.literal(""),z.coerce.number().positive()]).optional().default("").transform(v=>v===""?null:v),location:z.string().trim().max(300).default(""),details:z.string().trim().max(2000).default(""),companyRates:z.array(z.object({unit:unitSchema,rateNis:z.coerce.number().finite().positive("הכנסת החברה ליחידה חייבת להיות חיובית")}).strict()).default([]).refine(items=>new Set(items.map(x=>x.unit)).size===items.length,"כל יחידת מידה יכולה להופיע פעם אחת")}).strict();
export const vehicleSchema=z.object({number:text(50),name:text(150),fuelConsumption:z.union([z.literal(""),z.coerce.number().finite().positive("צריכת הדלק חייבת להיות חיובית").max(1000)]).optional().default("").transform(v=>v===""?null:v),notes:z.string().trim().max(2000).default("")}).strict();
const priceTierSchema=z.object({aboveQuantity:z.coerce.number().finite().positive("כמות המדרגה חייבת להיות חיובית"),rateNis:z.coerce.number().finite().positive("מחיר המדרגה חייב להיות חיובי"),appliesToAll:z.boolean().default(false)}).strict();
const fieldUnitRateSchema=z.object({unit:unitSchema,rateNis:z.coerce.number().finite().positive(),tiers:z.array(priceTierSchema).max(20).default([]).refine(tiers=>tiers.every((t,i)=>i===0||t.aboveQuantity>(tiers[i-1]?.aboveQuantity??0)),"כמויות המדרגות חייבות לעלות מדרגה לדרגה")}).strict();
export const fieldUnitRatesSchema=z.object({rates:z.array(fieldUnitRateSchema).refine(items=>new Set(items.map(x=>x.unit)).size===items.length,"כל יחידת מידה יכולה להופיע פעם אחת")}).strict();
// A refine rather than .int(): inside a union, zod 4 replaces a failed .int()'s message with a generic English one.
const optionalCount=(label:string)=>z.union([z.literal(""),z.coerce.number().refine(Number.isInteger,`${label} חייב להיות מספר שלם`).min(1,`${label} חייב להיות לפחות 1`).max(1000)]).optional().default("").transform(v=>v===""?null:v);
const villageSleepingOptionSchema=z.object({id:z.union([z.literal(""),id]).optional().default("").transform(v=>v===""?null:v),name:text(150),description:z.string().trim().max(2000).default(""),costPerDay:z.coerce.number().finite().nonnegative("העלות ליום אינה יכולה להיות שלילית").max(1_000_000),
  // פרסום לאורחים: כשמסומן, חובה מחיר לאדם ללילה, תיאור לאורחים, מספר יחידות ומספר אורחים מרבי ליחידה
  guestPublished:z.union([z.boolean(),z.enum(["0","1"])]).optional().default(false).transform(v=>v===true||v==="1"),
  guestDescription:z.string().trim().max(2000).optional().default(""),
  guestPrice:z.union([z.literal(""),z.coerce.number().finite().nonnegative("המחיר לאורח אינו יכול להיות שלילי").max(1_000_000)]).optional().default("").transform(v=>v===""?null:v),
  guestUnits:optionalCount("מספר היחידות"),
  guestMaxPeople:optionalCount("מספר האורחים ליחידה"),
  guestSecondNightFree:z.union([z.boolean(),z.enum(["0","1"])]).optional().default(true).transform(v=>v===true||v==="1")
}).strict().superRefine((option,ctx)=>{
  if(!option.guestPublished)return;
  const need=(ok:boolean,message:string)=>{if(!ok)ctx.addIssue({code:z.ZodIssueCode.custom,message:`${option.name}: ${message}`});};
  need(option.guestPrice!==null,"יש להזין מחיר לאדם ללילה לאורחים");
  need(option.guestUnits!==null,"יש להזין מספר יחידות לאורחים");
  need(option.guestMaxPeople!==null,"יש להזין מספר אורחים מרבי ליחידה");
  need(option.guestDescription!=="","יש להזין תיאור לאורחים");
});
export const villageSchema=z.object({name:text(150),description:z.string().trim().max(2000).default(""),location:z.string().trim().max(300).default(""),sleepingOptions:z.array(villageSleepingOptionSchema).max(50),availableMonths:z.array(z.coerce.number().int().min(1).max(12)).max(12).transform(months=>[...new Set(months)].sort((a,b)=>a-b))}).strict();
export const adminEventSchema=z.object({name:text(150),startDate:isoDate,endDate:isoDate,isPublished:z.boolean(),details:z.string().trim().max(2000).default("")}).strict().refine(x=>x.endDate>=x.startDate,{message:"תאריך הסיום חייב להיות אחרי תאריך ההתחלה",path:["endDate"]});
export const storeProductSchema=z.object({name:text(150),description:z.string().trim().max(2000).default(""),price:z.coerce.number({error:"המחיר אינו תקין"}).finite("המחיר אינו תקין").nonnegative("המחיר אינו יכול להיות שלילי").max(1_000_000)}).strict();
export const quoteSchema=z.object({text:text(300),cite:text(100)}).strict();
export const selfSignupSchema=z.object({
 token:z.string().min(1).max(512),
 name:text(100),
 email:z.string().trim().toLowerCase().email("כתובת הדוא״ל אינה תקינה").max(254),
 phone:text(30),
 nationalId:israeliIdSchema,
 password:passwordSchema,
 confirmation:z.string()
}).strict().refine(x=>x.password===x.confirmation,{message:"הסיסמאות אינן זהות",path:["confirmation"]});
