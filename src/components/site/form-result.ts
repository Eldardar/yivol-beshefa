import type { InquiryKind } from "@/content/site/types";

export type FormSearchParams = Promise<{ sent?: string; error?: string; community?: string; topic?: string }>;

/** Outcome of a no-JavaScript form submission, carried back in the query string by /api/public/inquiries. */
export async function formResult(searchParams: FormSearchParams, kind: InquiryKind) {
  const { sent, error } = await searchParams;
  if (sent === kind) return "sent" as const;
  if (error === "invalid" || error === "rate" || error === "server") return error;
  return undefined;
}
