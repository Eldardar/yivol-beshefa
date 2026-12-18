import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { csrfValue, currentUser, db } from "@/lib/server";
import { OAuthError, OAuthService } from "@/lib/services/oauth";

export const dynamic = "force-dynamic";

const PARAMS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "scope", "state", "resource"] as const;

/** Consent screen for the admin connector: an admin signs in and approves read-only access for Claude. */
export default async function Authorize({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const key of PARAMS) { const value = raw[key]; if (typeof value === "string") params.set(key, value); }
  const self = `/oauth/authorize?${params.toString()}`;

  let request;
  try { request = new OAuthService(db()).parseAuthorize(params); }
  catch (error) {
    return <AuthShell><div className="stack"><h1>לא ניתן לחבר</h1><p className="alert" role="alert">{error instanceof OAuthError ? error.message : "בקשת החיבור אינה תקינה"}</p></div></AuthShell>;
  }

  const user = await currentUser();
  if (!user) {
    // The session cookie is SameSite=Strict, so it isn't sent when Claude sends the browser here. Reload once from this
    // page (a same-site navigation) before deciding the admin isn't signed in.
    if ((await headers()).get("sec-fetch-site") === "cross-site") {
      return (
        <AuthShell>
          <meta httpEquiv="refresh" content={`0;url=${self}`} />
          <div className="stack"><p>ממשיכים…</p><p><a className="btn" href={self}>המשך</a></p></div>
        </AuthShell>
      );
    }
    redirect(`/login?next=${encodeURIComponent(self)}`);
  }
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") {
    return <AuthShell><div className="stack"><h1>לא ניתן לחבר</h1><p className="alert" role="alert">רק מנהלים יכולים לחבר את Claude לפאנל הניהול.</p></div></AuthShell>;
  }

  const csrf = await csrfValue();
  const host = new URL(request.redirectUri).host;
  return (
    <AuthShell>
      <form action="/api/oauth/authorize" method="post" className="stack">
        <h1>חיבור {request.client.name}</h1>
        <p>
          <strong>{request.client.name}</strong> מבקש גישה <strong>לקריאה, הוספה ועדכון</strong> (ללא מחיקה) של נתוני הניהול, בשם {user.name}:
          דוח רווח והפסד, הכנסות, הוצאות, משמרות, עובדים, הרשמות ממתינות, הזמנות אורחים ופניות מהאתר.
        </p>
        <p className="muted">המחבר יכול להוסיף ולעדכן חקלאים, חלקות, רכבים, קוטפים, משמרות (כטיוטה) והוצאות, בשמך וברישום ביומן. הוא אינו יכול למחוק, להעביר לארכיון, לבטל, לפרסם או לשלוח דבר. סיסמאות, פרטי בנק ותעודות זהות אינם נחשפים. החלפת סיסמה מנתקת את החיבור.</p>
        <p className="muted">לאחר האישור תועברו אל <span dir="ltr">{host}</span>.</p>
        <input type="hidden" name="csrf" value={csrf} />
        {[...params].map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <button className="btn" type="submit" name="decision" value="approve">אישור</button>
          <button className="btn secondary" type="submit" name="decision" value="deny">ביטול</button>
        </div>
      </form>
    </AuthShell>
  );
}
