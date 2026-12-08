"use client";
import { useRef } from "react";
import { useAction } from "@/lib/use-action";
import { toast } from "./toaster";

/**
 * Status picker for a record on an admin page (workers, farmers). Posts `action` with `idField`=id and `status`.
 * Moving to INACTIVE asks for confirmation first.
 */
export function StatusSelect<S extends string>({ csrf, action, idField, id, status, statuses, labels, inactiveConfirm, ariaLabel, disabled }: {
  csrf: string; action: string; idField: string; id: number; status: S; statuses: readonly S[]; labels: Record<S, string>;
  inactiveConfirm: string; ariaLabel: string; disabled?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const { run, busy } = useAction();

  async function change(next: S) {
    if (!formRef.current || busy || next === status) return;
    if (next === "INACTIVE" && !confirm(inactiveConfirm)) {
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
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name={idField} value={id} />
      <select
        key={status}
        className={`input status-select is-${status.toLowerCase()}`}
        name="status"
        defaultValue={status}
        disabled={disabled || busy}
        aria-label={ariaLabel}
        onChange={e => void change(e.target.value as S)}
      >
        {statuses.map(s => <option key={s} value={s}>{labels[s]}</option>)}
      </select>
    </form>
  );
}
