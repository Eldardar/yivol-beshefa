"use client";
import { useRef } from "react";
import { useAction } from "@/lib/use-action";
import { WORKER_STATUSES, WORKER_STATUS_LABEL, type WorkerStatus } from "@/lib/worker-status";
import { toast } from "./toaster";

/** Worker status picker on the admin workers page. "לא פעיל" closes the app for the worker. */
export function WorkerStatusSelect({ csrf, userId, status, disabled }: { csrf: string; userId: number; status: WorkerStatus; disabled?: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  const { run, busy } = useAction();

  async function change(next: WorkerStatus) {
    if (!formRef.current || busy || next === status) return;
    if (next === "INACTIVE" && !confirm("להעביר את העובד/ת ללא פעיל? האפליקציה תיסגר עבורו/ה.")) {
      formRef.current.reset();
      return;
    }
    const data = new FormData(formRef.current);
    data.set("status", next);
    const result = await run(data);
    if (!result.ok) {
      toast(result.error, "error");
      formRef.current?.reset();
    }
  }

  return (
    <form ref={formRef} action="/api/actions" method="post" className="switch-row" onSubmit={e => e.preventDefault()}>
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="action" value="setWorkerStatus" />
      <input type="hidden" name="userId" value={userId} />
      <select
        key={status}
        className={`input worker-status-select is-${status.toLowerCase()}`}
        name="status"
        defaultValue={status}
        disabled={disabled || busy}
        aria-label="מצב עובד"
        onChange={e => void change(e.target.value as WorkerStatus)}
      >
        {WORKER_STATUSES.map(s => <option key={s} value={s}>{WORKER_STATUS_LABEL[s]}</option>)}
      </select>
    </form>
  );
}
