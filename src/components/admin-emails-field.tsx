"use client";
import { useRef, useState } from "react";
import { PlusIcon, TrashIcon } from "./icons";

type Row = { id: number; value: string };

// A growable list of email inputs, all named `name`, so the form posts every address as a separate value.
export function AdminEmailsField({ initial, name = "email", max }: { initial: string[]; name?: string; max: number }) {
  const nextId = useRef(initial.length);
  const [rows, setRows] = useState<Row[]>(() => (initial.length ? initial : [""]).map((value, id) => ({ id, value })));
  const listRef = useRef<HTMLUListElement>(null);

  function add() {
    const id = ++nextId.current;
    setRows(r => [...r, { id, value: "" }]);
    // Focus the new box once it is rendered.
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLInputElement>(`[data-row="${id}"]`)?.focus());
  }

  return (
    <div className="stack">
      <ul ref={listRef} className="email-list">
        {rows.map((row, i) => (
          <li key={row.id} className="email-list-row">
            <input
              className="input"
              type="email"
              name={name}
              dir="ltr"
              inputMode="email"
              autoComplete="off"
              maxLength={254}
              placeholder="name@example.com"
              aria-label={`כתובת ${i + 1}`}
              data-row={row.id}
              value={row.value}
              onChange={e => { const value = e.target.value; setRows(r => r.map(x => (x.id === row.id ? { ...x, value } : x))); }}
            />
            <button
              type="button"
              className="icon-btn danger"
              aria-label={`הסרת ${row.value || `כתובת ${i + 1}`}`}
              title="הסרה"
              onClick={() => setRows(r => (r.length === 1 ? [{ id: ++nextId.current, value: "" }] : r.filter(x => x.id !== row.id)))}
            >
              <TrashIcon size={18} />
            </button>
          </li>
        ))}
      </ul>
      <div>
        <button type="button" className="btn secondary btn-sm btn-icon-leading" onClick={add} disabled={rows.length >= max}>
          <PlusIcon size={16} /><span>הוספת כתובת</span>
        </button>
      </div>
    </div>
  );
}
