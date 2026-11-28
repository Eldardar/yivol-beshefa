"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Marks a website inquiry handled / open again, then refreshes the list in place. */
export function InquiryHandledToggle({ id, handled, csrf }: { id: number; handled: boolean; csrf: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function toggle() {
    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch("/api/admin/inquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csrf, id, handled: !handled }) });
      if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "העדכון נכשל");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "העדכון נכשל");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={`btn btn-sm ${handled ? "secondary" : ""}`} onClick={toggle} disabled={busy}>{handled ? "החזרה לפתוחות" : "סימון כטופלה"}</button>
      {error && <span className="tag warn" role="alert">{error}</span>}
    </>
  );
}
