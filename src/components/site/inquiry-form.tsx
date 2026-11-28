"use client";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { ContactTopic, InquiryKind } from "@/content/site/types";
import type { SiteContent } from "@/content/site";
import { Arrow } from "./marks";

type Labels = SiteContent["forms"];
type Status = { state: "idle" } | { state: "sending" } | { state: "sent" } | { state: "error"; message: string; fields: Record<string, string> };

type Props = {
  kind: InquiryKind;
  labels: Labels;
  /** Visitor-facing path of the page the form is on, to come back to when JavaScript is off. */
  returnPath: string;
  communities?: Array<{ slug: string; name: string }>;
  defaultCommunity?: string;
  defaultTopic?: ContactTopic;
  /** Result of a no-JavaScript submission, read from the page's query string. */
  initial?: "sent" | "invalid" | "rate" | "server";
};

const ENDPOINT = "/api/public/inquiries";

export function InquiryForm({ kind, labels, returnPath, communities = [], defaultCommunity, defaultTopic, initial }: Props) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<Status>(
    initial === "sent" ? { state: "sent" }
    : initial ? { state: "error", message: initial === "rate" ? labels.rateLimited : initial === "invalid" ? labels.fixErrors : labels.genericError, fields: {} }
    : { state: "idle" },
  );
  const fieldError = (name: string) => (status.state === "error" ? status.fields[name] : undefined);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setStatus({ state: "sending" });
    try {
      const response = await fetch(ENDPOINT, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; fields?: Record<string, keyof Labels["errors"]> };
      if (response.ok && body.ok) {
        setStatus({ state: "sent" });
        // The confirmation is shorter than the form; bring it into view instead of leaving the visitor at the footer.
        requestAnimationFrame(() => document.getElementById("form")?.scrollIntoView({ block: "center", behavior: "smooth" }));
        return;
      }
      const fields = Object.fromEntries(Object.entries(body.fields ?? {}).map(([field, key]) => [field, labels.errors[key] ?? labels.errors.tooLong]));
      setStatus({ state: "error", message: body.error === "rate" ? labels.rateLimited : body.error === "invalid" ? labels.fixErrors : labels.genericError, fields });
      // Move focus to the first invalid field so keyboard and screen-reader users land on it.
      const first = Object.keys(fields)[0];
      if (first) form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    } catch {
      setStatus({ state: "error", message: labels.genericError, fields: {} });
    }
  }

  if (status.state === "sent") {
    const done = labels.success[kind];
    return (
      <div className="s-form-done" role="status" id="form">
        <p className="s-h3" style={{ fontFamily: "var(--s-font-display)", fontWeight: 700 }}>{done.title}</p>
        <p className="s-body">{done.body}</p>
        <button type="button" className="s-link" style={{ background: "none", border: 0, padding: 0, justifySelf: "start" }} onClick={() => setStatus({ state: "idle" })}>{labels.sendAnother}</button>
      </div>
    );
  }

  const f = labels.fields;
  const field = (name: string, label: string, input: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode, opts: { required?: boolean; hint?: string } = {}) => {
    const fieldId = `${id}-${name}`, error = fieldError(name), hintId = opts.hint ? `${fieldId}-hint` : undefined, errorId = error ? `${fieldId}-error` : undefined;
    return (
      <div className="s-field">
        <label htmlFor={fieldId}>{label} {opts.required ? <span className="s-req" aria-hidden="true">*</span> : <span className="s-hint">({labels.optional})</span>}</label>
        {opts.hint && <span className="s-hint" id={hintId}>{opts.hint}</span>}
        {input({ id: fieldId, "aria-invalid": error ? true : undefined, "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined })}
        {error && <span className="s-field-error" id={errorId}>{error}</span>}
      </div>
    );
  };

  return (
    <form ref={formRef} id="form" className="s-form" action={ENDPOINT} method="post" onSubmit={onSubmit} noValidate={false}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="return" value={returnPath} />
      <div className="s-hp" aria-hidden="true">
        <label htmlFor={`${id}-website`}>{f.website}</label>
        <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {status.state === "error" && <p className="s-form-status s-form-status--error" role="alert">{status.message}</p>}

      {kind === "contact" && field("topic", f.topic, props => (
        <select {...props} name="topic" className="s-input" required defaultValue={defaultTopic ?? ""}>
          <option value="" disabled>—</option>
          {Object.entries(f.topics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      ), { required: true })}

      <div className="s-form__row">
        {field("name", f.name, props => <input {...props} name="name" className="s-input" required minLength={2} maxLength={120} autoComplete="name" />, { required: true })}
        {kind === "farmer" && field("farm", f.farm, props => <input {...props} name="farm" className="s-input" maxLength={150} autoComplete="organization" />)}
      </div>
      <div className="s-form__row">
        {field("email", f.email, props => <input {...props} name="email" type="email" dir="ltr" className="s-input" required maxLength={200} autoComplete="email" />, { required: true })}
        {field("phone", f.phone, props => <input {...props} name="phone" type="tel" dir="ltr" className="s-input" required={kind !== "contact"} maxLength={20} autoComplete="tel" style={{ textAlign: "end" }} />, { required: kind !== "contact" })}
      </div>

      {kind === "join" && (
        <>
          {field("community", f.community, props => (
            <select {...props} name="community" className="s-input" defaultValue={defaultCommunity ?? "any"}>
              <option value="any">{f.communityAny}</option>
              {communities.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          ))}
          <div className="s-form__row">
            {field("start", f.start, props => <input {...props} name="start" className="s-input" maxLength={100} />, { hint: f.startHint })}
            {field("duration", f.duration, props => (
              <select {...props} name="duration" className="s-input" defaultValue="">
                <option value="">—</option>
                {Object.entries(f.durations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            ))}
          </div>
        </>
      )}

      {kind === "farmer" && (
        <>
          <div className="s-form__row">
            {field("location", f.location, props => <input {...props} name="location" className="s-input" maxLength={200} />)}
            {field("crops", f.crops, props => <input {...props} name="crops" className="s-input" maxLength={300} />)}
          </div>
          <fieldset className="s-field">
            <legend>{f.needs} <span className="s-hint">({labels.optional})</span></legend>
            <div className="s-checks" style={{ marginBlockStart: "0.5rem" }}>
              {Object.entries(f.needOptions).map(([value, label]) => (
                <label key={value} className="s-check"><input type="checkbox" name="needs" value={value} /><span>{label}</span></label>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {field("message", kind === "join" ? f.about : f.message, props => <textarea {...props} name="message" className="s-input" maxLength={3000} required={kind === "contact"} minLength={kind === "contact" ? 2 : undefined} />, { required: kind === "contact", hint: kind === "join" ? f.aboutHint : undefined })}

      <div className="s-field">
        <label className="s-consent">
          <input type="checkbox" name="consent" value="on" required aria-invalid={fieldError("consent") ? true : undefined} aria-describedby={fieldError("consent") ? `${id}-consent-error` : undefined} />
          <span>{f.consent}</span>
        </label>
        {fieldError("consent") && <span className="s-field-error" id={`${id}-consent-error`}>{fieldError("consent")}</span>}
      </div>

      <div>
        <button type="submit" className="s-btn s-btn--primary" disabled={status.state === "sending"} aria-busy={status.state === "sending"}>
          {status.state === "sending" ? labels.sending : labels.submit[kind]} <Arrow />
        </button>
      </div>
    </form>
  );
}
