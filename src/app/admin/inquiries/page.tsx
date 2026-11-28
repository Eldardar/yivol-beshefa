import { AppShell } from "@/components/nav";
import { InquiryHandledToggle } from "@/components/inquiry-handled-toggle";
import { siteContent } from "@/content/site";
import { formatHebrewDateTime } from "@/lib/dates";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { SiteInquiryService } from "@/lib/services/site-inquiries";

export const dynamic = "force-dynamic";

const KIND_LABELS = { join: "הצטרפות לקהילה", farmer: "פניית חקלאי", contact: "יצירת קשר" } as const;

/** Submissions from the public website's forms (join, farmer, contact). */
export default async function AdminInquiries() {
  const user = await requireAdmin();
  const csrf = await csrfValue();
  const rows = new SiteInquiryService(db()).list();
  const f = siteContent("he").forms.fields;
  const communities = Object.fromEntries(siteContent("he").communities.map(c => [c.slug, c.name]));
  const detailLabel: Record<string, string> = { community: f.community, start: f.start, duration: f.duration, farm: f.farm, location: f.location, crops: f.crops, needs: f.needs };
  const detailValue = (key: string, value: unknown): string => {
    if (key === "community") return value === "any" ? f.communityAny : communities[String(value)] ?? String(value);
    if (key === "duration") return f.durations[value as keyof typeof f.durations] ?? String(value);
    if (key === "needs" && Array.isArray(value)) return value.map(v => f.needOptions[v as keyof typeof f.needOptions] ?? v).join(", ");
    return String(value);
  };
  const open = rows.filter(row => !row.handled_at), done = rows.filter(row => row.handled_at);

  const list = (items: typeof rows) => items.map(row => {
    const details = JSON.parse(row.details) as Record<string, unknown>;
    return (
      <article key={row.id} className="card stack">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem 1rem", alignItems: "center", justifyContent: "space-between" }}>
          <h3>{row.name}</h3>
          <span className="tag">{KIND_LABELS[row.kind]}{row.topic ? ` · ${f.topics[row.topic as keyof typeof f.topics] ?? row.topic}` : ""}</span>
        </div>
        <p className="muted">{formatHebrewDateTime(row.created_at)}</p>
        <p><a href={`mailto:${row.email}`} dir="ltr">{row.email}</a>{row.phone && <> · <a href={`tel:${row.phone}`} dir="ltr">{row.phone}</a></>}</p>
        {Object.keys(details).length > 0 && (
          <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "0.25rem 1rem", margin: 0 }}>
            {Object.entries(details).map(([key, value]) => <div key={key} style={{ display: "contents" }}><dt style={{ fontWeight: 600 }}>{detailLabel[key] ?? key}</dt><dd style={{ margin: 0 }}>{detailValue(key, value)}</dd></div>)}
          </dl>
        )}
        {row.message && <p style={{ whiteSpace: "pre-wrap" }}>{row.message}</p>}
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}><InquiryHandledToggle id={row.id} handled={Boolean(row.handled_at)} csrf={csrf} /></div>
      </article>
    );
  });

  return (
    <AppShell user={user}>
      <h1>פניות מהאתר</h1>
      <section className="stack">
        <h2>פתוחות ({open.length})</h2>
        {open.length === 0 ? <p className="muted">אין פניות פתוחות.</p> : list(open)}
      </section>
      {done.length > 0 && (
        <section className="stack">
          <h2>טופלו ({done.length})</h2>
          {list(done)}
        </section>
      )}
    </AppShell>
  );
}
