"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "./modal";
import { PlusIcon, TrashIcon } from "./icons";
import { MAX_CATEGORY_NAME, type ExpenseCategory } from "@/lib/services/expense-categories";

async function send(method: "POST" | "DELETE", body: Record<string, unknown>) {
  const res = await fetch("/api/admin/expense-categories", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json() as { error?: string };
  if (!res.ok) throw new Error(data.error ?? "הפעולה נכשלה");
}

function DeleteCategoryButton({ csrf, category }: { csrf: string; category: ExpenseCategory }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await send("DELETE", { csrf, id: category.id });
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "המחיקה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="icon-btn danger" aria-label={`מחיקת ${category.name}`} title="מחיקה" onClick={() => setOpen(true)}><TrashIcon size={18} /></button>
      {open && (
        <Modal title="מחיקת קטגוריה" onClose={() => setOpen(false)}>
          <div className="stack">
            <p>למחוק את הקטגוריה <strong>{category.name}</strong>?</p>
            {category.usage > 0 && <p className="muted">{category.usage === 1 ? "הוצאה אחת מסווגת" : `${category.usage} הוצאות מסווגות`} בקטגוריה הזו. הן יישארו מסווגות בה, אבל הוצאות חדשות לא יסווגו אליה.</p>}
            {error && <p className="alert" role="alert">{error}</p>}
            <div className="actions">
              <button type="button" className="btn danger" disabled={busy} onClick={confirm}>{busy ? "מוחק…" : "מחיקה"}</button>
              <button type="button" className="btn secondary" disabled={busy} onClick={() => setOpen(false)}>ביטול</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function ExpenseCategoriesEditor({ csrf, categories }: { csrf: string; categories: ExpenseCategory[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      await send("POST", { csrf, name });
      setName("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ההוספה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <form className="category-add" onSubmit={add}>
        <input className="input" value={name} onChange={e => setName(e.target.value)} maxLength={MAX_CATEGORY_NAME} placeholder="שם קטגוריה חדשה" aria-label="שם קטגוריה חדשה" disabled={busy} />
        <button className="btn btn-icon-leading" disabled={busy || !name.trim()}><PlusIcon size={16} /><span>הוספה</span></button>
      </form>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>קטגוריה</th><th>הוצאות מסווגות</th><th>פעולות</th></tr></thead>
          <tbody>
            {categories.length === 0 && <tr><td colSpan={3} className="muted">אין קטגוריות. הוצאות חדשות לא יסווגו עד שתתווסף קטגוריה.</td></tr>}
            {categories.map(category => (
              <tr key={category.id}>
                <td>{category.name}</td>
                <td>{category.usage}</td>
                <td><div className="actions-cell"><DeleteCategoryButton csrf={csrf} category={category} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
