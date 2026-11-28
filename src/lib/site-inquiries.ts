import { z } from "zod";
import type { InquiryKind } from "@/content/site/types";

// Validation for the public website's forms. Error messages are keys into the content's `forms.errors`,
// so the same schema serves every locale.
export type InquiryErrorKey = "name" | "email" | "phone" | "message" | "consent" | "topic" | "tooLong";

export const DURATIONS = ["weeks", "1-3m", "3-6m", "6m+", "unsure"] as const;
export const NEEDS = ["teams", "harvest", "workforce", "tech", "partnership"] as const;
export const TOPICS = ["member", "farmer", "guest", "partner", "general"] as const;

const text = (max: number) => z.string().trim().max(max, "tooLong");
const name = z.string().trim().min(2, "name").max(120, "tooLong");
const email = z.string().trim().max(200, "tooLong").email("email");
const phone = z.string().trim().regex(/^\+?[0-9\s\-()]{7,20}$/, "phone");
const optionalPhone = z.union([z.literal(""), phone]);
const consent = z.string().refine(v => v === "on", "consent").transform(() => "on" as const);

const joinSchema = z.object({
  kind: z.literal("join"), name, email, phone, consent,
  community: text(80).default(""),
  start: text(100).default(""),
  duration: z.enum(DURATIONS).or(z.literal("")).default(""),
  message: text(3000).default(""),
});

const farmerSchema = z.object({
  kind: z.literal("farmer"), name, email, phone, consent,
  farm: text(150).default(""),
  location: text(200).default(""),
  crops: text(300).default(""),
  needs: z.array(z.enum(NEEDS)).max(NEEDS.length).default([]),
  message: text(3000).default(""),
});

const contactSchema = z.object({
  kind: z.literal("contact"), name, email, phone: optionalPhone.default(""), consent,
  topic: z.enum(TOPICS, { errorMap: () => ({ message: "topic" }) }),
  message: z.string().trim().min(2, "message").max(3000, "tooLong"),
});

export const inquirySchema = z.discriminatedUnion("kind", [joinSchema, farmerSchema, contactSchema]);
export type Inquiry = z.infer<typeof inquirySchema>;

/** Reads a submitted form into the schema's shape (multi-value fields become arrays). */
export function inquiryFromForm(form: FormData): unknown {
  // Absent fields count as empty, so they fail with their own message ("name", "email"…) rather than "Required".
  const value: Record<string, unknown> = { name: "", email: "", phone: "", message: "", consent: "" };
  for (const key of new Set(form.keys())) {
    const all = form.getAll(key).filter((v): v is string => typeof v === "string");
    value[key] = key === "needs" ? all : (all[0] ?? "");
  }
  return value;
}

/** Field → error key, for showing messages next to each field. */
export function inquiryErrors(error: z.ZodError): Record<string, InquiryErrorKey> {
  const out: Record<string, InquiryErrorKey> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    const known: InquiryErrorKey[] = ["name", "email", "phone", "message", "consent", "topic", "tooLong"];
    out[field] ??= known.includes(issue.message as InquiryErrorKey) ? (issue.message as InquiryErrorKey) : field === "consent" ? "consent" : "tooLong";
  }
  return out;
}

export function isInquiryKind(value: unknown): value is InquiryKind {
  return value === "join" || value === "farmer" || value === "contact";
}
