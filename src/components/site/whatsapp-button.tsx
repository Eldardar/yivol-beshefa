"use client";
// Floating WhatsApp chat button, fixed to the viewport corner on every public-site page.
// Clicking it opens a short questionnaire; the answers (plus the page the visitor came from) become the
// chat's first message. The link itself carries a per-page opening message, so it still works without JavaScript.
// Any other link marked `data-wa-topic="<topic>"` opens the same questionnaire with that topic chosen;
// its own href stays as the fallback.
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteContent } from "@/content/site";
import { whatsAppTopics, type WhatsAppPage, type WhatsAppTopic } from "@/content/site/he/whatsapp";
import { SITE_PREFIX } from "@/lib/hosts";

type Content = SiteContent["whatsapp"];
type Question = { label: string; hint?: string; type?: "date"; options?: readonly string[]; multi?: boolean };

type Props = {
  content: Content;
  /** Section name shown in the message, keyed by first path segment ("" is the home page). */
  pageLabels: Record<string, string>;
  communities: Array<{ slug: string; name: string }>;
};

/** `number` is international digits only (no +, spaces or leading 0), as wa.me expects. */
const chatLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
const stripQuestionMark = (label: string) => label.replace(/[?؟]\s*$/, "");
/** "2026-12-03" → "03/12/2026", the way Israelis write dates. */
const formatDate = (iso: string) => iso.split("-").reverse().join("/");
/** Today in the visitor's own time zone, as a date input expects. */
const today = () => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/** Works both under the /site prefix (before the hostname split) and at the site root. */
function readPath(pathname: string) {
  const path = pathname.startsWith(SITE_PREFIX) ? pathname.slice(SITE_PREFIX.length) : pathname;
  const [section = "", sub] = path.split("/").filter(Boolean);
  return { section, sub };
}

export function WhatsAppButton({ content, pageLabels, communities }: Props) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { section, sub } = readPath(usePathname() ?? "/");
  const page = (section in content.pageMessages ? section : "") as WhatsAppPage;
  const community = section === "communities" && sub ? communities.find(c => c.slug === sub)?.name : undefined;
  const pageLabel = [pageLabels[page] ?? pageLabels[""], community].filter(Boolean).join(" · ");
  const pageMessage = community ? content.pageMessages.community.replace("{community}", community) : content.pageMessages[page];

  const [chosen, setChosen] = useState<WhatsAppTopic | null>(null);
  const topic = chosen ?? content.pageTopics[page] ?? null;
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  // Keyed by "topic.question" so switching topics keeps what was typed under each.
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});

  const d = content.dialog, m = content.message;
  const questions = Object.entries(((content.questions as Partial<Record<WhatsAppTopic, Record<string, Question>>>)[topic ?? "general"]) ?? {});

  function composed() {
    const lines = [m.greeting, `${m.page}: ${pageLabel}`];
    if (topic) lines.push(`${m.topic}: ${d.topics[topic]}`);
    if (name.trim()) lines.push(`${m.name}: ${name.trim()}`);
    for (const [key, q] of questions) {
      const raw = answers[`${topic}.${key}`];
      const value = Array.isArray(raw) ? raw.join(", ") : q.type === "date" && raw ? formatDate(raw) : raw?.trim();
      if (value) lines.push(`${stripQuestionMark(q.label)}: ${value}`);
    }
    if (note.trim()) lines.push(`${m.note}: ${note.trim()}`);
    return lines.join("\n");
  }

  const set = (key: string, value: string | string[]) => setAnswers(prev => ({ ...prev, [`${topic}.${key}`]: value }));
  const toggle = (key: string, option: string) => {
    const current = (answers[`${topic}.${key}`] as string[] | undefined) ?? [];
    set(key, current.includes(option) ? current.filter(o => o !== option) : [...current, option]);
  };
  const close = () => dialogRef.current?.close();

  useEffect(() => {
    // Capture phase, so this runs before Next's <Link> handler, which then sees the click is handled.
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const trigger = (event.target as Element | null)?.closest?.<HTMLElement>("[data-wa-topic]");
      const dialog = dialogRef.current;
      if (!trigger || !dialog?.showModal) return;
      event.preventDefault();
      const wanted = trigger.dataset.waTopic as WhatsAppTopic;
      if ((whatsAppTopics as readonly string[]).includes(wanted)) setChosen(wanted);
      if (!dialog.open) dialog.showModal();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return (
    <>
      <a
        className="s-whatsapp"
        href={chatLink(content.number, pageMessage)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={content.label}
        title={content.label}
        aria-haspopup="dialog"
        onClick={event => {
          if (!dialogRef.current?.showModal) return; // very old browsers: follow the link
          event.preventDefault();
          dialogRef.current.showModal();
        }}
      >
        <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
        </svg>
      </a>

      <dialog
        ref={dialogRef}
        className="s-wa-dialog"
        aria-labelledby={`${id}-title`}
        // A click on the backdrop lands on the <dialog> element itself.
        onClick={event => { if (event.target === event.currentTarget) close(); }}
      >
        <div className="s-wa-panel">
          <header className="s-wa-head">
            <div>
              <h2 id={`${id}-title`} className="s-wa-title">{d.title}</h2>
              <p className="s-wa-intro">{d.intro}</p>
            </div>
            <button type="button" className="s-wa-close" onClick={close} aria-label={d.close}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </header>

          <div className="s-form s-wa-form">
            <fieldset className="s-field">
              <legend>{d.topic}</legend>
              <div className="s-checks">
                {whatsAppTopics.map(t => (
                  <label key={t} className="s-check">
                    <input type="radio" name={`${id}-topic`} checked={topic === t} onChange={() => setChosen(t)} />
                    <span>{d.topics[t]}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {questions.map(([key, q]) => {
              const fieldId = `${id}-${topic}-${key}`;
              const value = answers[`${topic}.${key}`];
              if (q.options) {
                return (
                  <fieldset key={fieldId} className="s-field">
                    <legend>{q.label}</legend>
                    <div className="s-checks">
                      {q.options.map(option => (
                        <label key={option} className="s-check">
                          {q.multi
                            ? <input type="checkbox" checked={Array.isArray(value) && value.includes(option)} onChange={() => toggle(key, option)} />
                            : <input type="radio" name={fieldId} checked={value === option} onChange={() => set(key, option)} />}
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                );
              }
              return (
                <div key={fieldId} className="s-field">
                  <label htmlFor={fieldId}>{q.label}</label>
                  {q.hint && <span className="s-hint" id={`${fieldId}-hint`}>{q.hint}</span>}
                  <input id={fieldId} className="s-input" type={q.type ?? "text"} min={q.type === "date" ? today() : undefined} value={(value as string) ?? ""} onChange={e => set(key, e.target.value)} aria-describedby={q.hint ? `${fieldId}-hint` : undefined} inputMode={key === "people" ? "numeric" : undefined} />
                </div>
              );
            })}

            <div className="s-field">
              <label htmlFor={`${id}-name`}>{d.name}</label>
              <input id={`${id}-name`} className="s-input" value={name} onChange={e => setName(e.target.value)} autoComplete="name" />
            </div>
            <div className="s-field">
              <label htmlFor={`${id}-note`}>{d.note}</label>
              <textarea id={`${id}-note`} className="s-input s-wa-note" value={note} onChange={e => setNote(e.target.value)} rows={2} />
            </div>
          </div>

          <footer className="s-wa-actions">
            <a className="s-btn s-wa-send" href={chatLink(content.number, composed())} target="_blank" rel="noopener noreferrer" onClick={close}>{d.send}</a>
            <a className="s-wa-skip" href={chatLink(content.number, pageMessage)} target="_blank" rel="noopener noreferrer" onClick={close}>{d.skip}</a>
          </footer>
        </div>
      </dialog>
    </>
  );
}
