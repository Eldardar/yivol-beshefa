"use client";
import { useEffect, useRef, useState } from "react";
import type { Unit } from "@/lib/units";

type Props = {
  csrf: string;
  shiftId: number;
  actualStartTime: string;
  actualEndTime: string;
  notes: string;
  results: Array<{ unit: Unit; result: string }>;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// תצוגה מקדימה של דוח הסיכום שיישלח לחקלאי. נבנה מחדש בשרת (באיחור קצר) בכל שינוי בטופס הסיום.
export function FinishReportPreview({ csrf, shiftId, actualStartTime, actualEndTime, notes, results }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const urlRef = useRef<string | null>(null);
  const resultsKey = JSON.stringify(results);
  const timesValid = TIME.test(actualStartTime) && TIME.test(actualEndTime);

  useEffect(() => {
    if (!timesValid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/admin/shifts/${shiftId}/report`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csrf, actualStartTime, actualEndTime, notes, results: JSON.parse(resultsKey) }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? "לא ניתן להפיק את הדוח");
        }
        const blob = await res.blob();
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(blob);
        setUrl(urlRef.current);
        setError("");
      } catch (e) {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : "לא ניתן להפיק את הדוח");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [csrf, shiftId, actualStartTime, actualEndTime, notes, resultsKey, timesValid]);

  // ה-URL האחרון משתחרר כשהתצוגה נסגרת
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  return (
    <div className="report-preview">
      {!timesValid ? <p className="muted">יש להזין שעות התחלה וסיום תקינות כדי לראות את הדוח.</p>
        : error ? <p className="alert" role="alert">{error}</p>
        : null}
      {url && (
        <>
          <iframe className={`report-preview-frame${loading ? " is-loading" : ""}`} src={`${url}#toolbar=0&navpanes=0&view=FitH`} title="תצוגה מקדימה של דוח הסיכום" />
          <p className="muted report-preview-links">
            {loading ? "מעדכן…" : "הדוח מתעדכן לפי מה שהוזן בטופס."}{" "}
            <a href={url} target="_blank" rel="noopener">פתיחה בחלון חדש</a>
          </p>
        </>
      )}
      {!url && timesValid && !error && <p className="muted">מכין תצוגה מקדימה…</p>}
    </div>
  );
}
