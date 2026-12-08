"use client";
import { useRef, useState } from "react";
import { XIcon } from "./icons";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A chip ("tag") input for email addresses: typing an address and pressing Space, Enter or comma turns it
// into a chip with an X to remove it. Pasting several addresses makes a chip for each. Each chip posts as
// a hidden input named `name`, so the form sends every address as a separate value.
export function AdminEmailsField({ initial, name = "email", max }: { initial: string[]; name?: string; max: number }) {
  const [emails, setEmails] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const full = emails.length >= max;

  /** Turns text into chips. Returns false (and keeps the text) when an address is invalid. */
  function commit(text: string): boolean {
    const parts = text.split(/[\s,;]+/).map(p => p.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) return true;
    const bad = parts.find(p => !EMAIL.test(p));
    if (bad) { setError(`כתובת דוא״ל לא תקינה: ${bad}`); return false; }
    const next = [...emails];
    for (const p of parts) if (!next.includes(p)) next.push(p);
    if (next.length > max) { setError(`ניתן לשמור עד ${max} כתובות`); return false; }
    setEmails(next);
    setDraft("");
    setError("");
    return true;
  }

  function remove(email: string) {
    setEmails(list => list.filter(e => e !== email));
    setError("");
    inputRef.current?.focus();
  }

  // Space and comma are caught from the text itself, not the key: Android keyboards report most keys as
  // "Unidentified", so a keydown check alone would miss them there.
  function onChange(value: string) {
    const cut = Math.max(...[" ", ",", ";", "\n", "\t"].map(sep => value.lastIndexOf(sep)));
    if (cut < 0) { setDraft(value); if (error) setError(""); return; }
    if (commit(value.slice(0, cut))) setDraft(value.slice(cut + 1));
    else setDraft(value.slice(0, cut));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      // Enter would otherwise submit the form; with an empty box it still does.
      if (draft.trim()) { e.preventDefault(); commit(draft); }
    } else if (e.key === "Backspace" && draft === "" && emails.length) {
      e.preventDefault();
      setDraft(emails[emails.length - 1]!);
      setEmails(list => list.slice(0, -1));
    }
  }

  function onPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text");
    if (!/[\s,;]/.test(text.trim())) return;
    e.preventDefault();
    if (!commit(draft + text)) setDraft((draft + text).trim());
  }

  return (
    <div className="stack">
      {/* Clicking the empty part of the box focuses the text input, like a single field. */}
      <div className={`chip-input${error ? " invalid" : ""}`} onClick={e => { if (e.target === e.currentTarget) inputRef.current?.focus(); }}>
        {emails.map(email => (
          <span className="chip" key={email} dir="ltr">
            <input type="hidden" name={name} value={email} />
            <span className="chip-label">{email}</span>
            <button type="button" className="chip-remove" aria-label={`הסרת ${email}`} title="הסרה" onClick={() => remove(email)}>
              <XIcon size={14} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          className="chip-input-text"
          type="text"
          dir="ltr"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          disabled={full}
          placeholder={full ? "" : emails.length ? "כתובת נוספת…" : "name@example.com"}
          aria-label="הוספת כתובת דוא״ל"
          aria-invalid={error ? true : undefined}
          aria-describedby="admin-emails-hint"
          value={draft}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          // Text left in the box when moving on (e.g. clicking Save) still becomes a chip.
          onBlur={() => commit(draft)}
        />
      </div>
      {error
        ? <p className="chip-input-error" role="alert">{error}</p>
        : <p className="muted" id="admin-emails-hint">הקלדת כתובת ולחיצה על רווח או Enter מוסיפה אותה. אפשר גם להדביק כמה כתובות יחד.</p>}
    </div>
  );
}
