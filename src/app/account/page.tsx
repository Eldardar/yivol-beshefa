import { AppShell } from "@/components/nav";
import { PasswordRules } from "@/components/password-rules";
import { csrfValue, db, requireUser } from "@/lib/server";
import { PickerService } from "@/lib/services/picker";
import { BankDetailsFields } from "@/components/bank-details-fields";
import { AvatarEditor } from "@/components/avatar-editor";
import { AvatarService } from "@/lib/services/avatars";
import { cookies } from "next/headers";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { THEME_COOKIE, parseThemePreference } from "@/lib/sun-theme";
import { ActionForm } from "@/components/action-form";
import { GuestBookingService } from "@/lib/services/guest-bookings";
import { AdminNotificationEmailService, MAX_NOTIFICATION_EMAILS } from "@/lib/services/admin-notification-emails";
import { AdminEmailsField } from "@/components/admin-emails-field";

export const dynamic = "force-dynamic";

export default async function Account({ searchParams }: { searchParams: Promise<{ error?: string; detailsError?: string; detailsSaved?: string; bankError?: string; bankSaved?: string; bookingAlertsSaved?: string; adminEmailsSaved?: string }> }) {
  const user = await requireUser();
  const csrf = await csrfValue();
  const { error, detailsError, detailsSaved, bankError, bankSaved, bookingAlertsSaved, adminEmailsSaved } = await searchParams;
  const pickers = new PickerService(db());
  const personalDetails = pickers.personalDetails(user.id);
  const bankDetails = pickers.bankDetails(user.id);
  const themePref = user.role === "ADMIN" ? parseThemePreference((await cookies()).get(THEME_COOKIE)?.value) : null;
  const bookingAlerts = user.role === "ADMIN" ? new GuestBookingService(db()).alertSettings(user.id) : null;
  const adminEmails = user.role === "ADMIN" ? new AdminNotificationEmailService(db()).list() : null;

  return (
    <AppShell user={user}>
      <h1>החשבון שלי</h1>
      <section className="card" id="avatar">
        <div className="record-card-body">
          <span className="record-card-name">{user.name}</span>
          <span className="muted">{user.email}</span>
        </div>
        <AvatarEditor csrf={csrf} userId={user.id} name={user.name} avatarVersion={new AvatarService(db()).version(user.id)} />
      </section>
      {themePref && (
        <section className="card">
          <h2>מצב תצוגה</h2>
          <p className="muted">במצב אוטומטי התצוגה עוברת למצב כהה בשקיעה וחוזרת למצב בהיר בזריחה. הבחירה נשמרת בדפדפן הזה.</p>
          <ThemeSwitcher initial={themePref} />
        </section>
      )}
      {bookingAlerts && (
        <section className="card" id="booking-alerts">
          <h2>התראות על הזמנות אירוח</h2>
          <p className="muted">כשאורח/ת מזמין/ה לינה באתר. ההזמנה מופיעה תמיד גם בעמוד ההתראות ובעמוד הזמנות האירוח.</p>
          {bookingAlertsSaved && <p className="alert" role="status">ההעדפות נשמרו</p>}
          <ActionForm className="stack">
            <input type="hidden" name="csrf" value={csrf} />
            <input type="hidden" name="action" value="bookingAlerts" />
            <label className="checkbox-row"><input type="checkbox" name="push" value="1" defaultChecked={bookingAlerts.push} /><span>התראת דחיפה לטלפון ולדפדפן</span></label>
            <label className="checkbox-row"><input type="checkbox" name="email" value="1" defaultChecked={bookingAlerts.email} /><span>הודעה בדוא״ל ל-<span dir="ltr">{user.email}</span></span></label>
            <div><button className="btn">שמירה</button></div>
          </ActionForm>
        </section>
      )}
      {adminEmails && (
        <section className="card" id="admin-emails">
          <h2>כתובות דוא״ל של מנהלים להתראות</h2>
          <p className="muted">כל הכתובות ברשימה מקבלות בדוא״ל התראות ועדכונים למנהלים: הזמנות אירוח חדשות ופניות חדשות מהאתר. הכתובות לא חייבות להיות של משתמשים באפליקציה. ההגדרה משותפת לכל המנהלים.</p>
          {adminEmailsSaved && <p className="alert" role="status">רשימת הכתובות נשמרה</p>}
          {adminEmails.length === 0 && <p className="alert" role="status">הרשימה ריקה: אף כתובת לא מקבלת כרגע התראות בדוא״ל (מלבד מנהלים שבחרו לקבל הודעות על הזמנות לכתובת שלהם).</p>}
          <ActionForm className="stack">
            <input type="hidden" name="csrf" value={csrf} />
            <input type="hidden" name="action" value="adminNotificationEmails" />
            <AdminEmailsField key={adminEmails.join(",")} initial={adminEmails} name="notificationEmail" max={MAX_NOTIFICATION_EMAILS} />
            <div><button className="btn">שמירה</button></div>
          </ActionForm>
        </section>
      )}
      <section className="card">
        <h2>פרטים אישיים</h2>
        {detailsError && <p className="alert" role="alert">{detailsError}</p>}
        {detailsSaved && !detailsError && <p className="alert" role="status">הפרטים נשמרו בהצלחה</p>}
        <form action="/api/account/personal-details" method="post" className="stack">
          <input type="hidden" name="csrf" value={csrf} />
          <div className="field">
            <label htmlFor="dateOfBirth">תאריך לידה</label>
            <input className="input" id="dateOfBirth" type="date" name="dateOfBirth" defaultValue={personalDetails?.dateOfBirth ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="favoriteFruit">פרי אהוב</label>
            <input className="input" id="favoriteFruit" type="text" name="favoriteFruit" maxLength={100} defaultValue={personalDetails?.favoriteFruit ?? ""} />
          </div>
          <button className="btn" type="submit">שמירה</button>
        </form>
      </section>
      <section className="card" id="bank">
        <h2>פרטי חשבון בנק</h2>
        {bankError && <p className="alert" role="alert">{bankError}</p>}
        {bankSaved && !bankError && <p className="alert" role="status">פרטי החשבון נשמרו בהצלחה</p>}
        <form action="/api/account/bank-details" method="post" className="stack">
          <input type="hidden" name="csrf" value={csrf} />
          <BankDetailsFields initial={bankDetails} />
          <button className="btn" type="submit">שמירה</button>
        </form>
      </section>
      <section className="card">
        <h2>החלפת סיסמה</h2>
        {error && <p className="alert" role="alert">{error}</p>}
        <form action="/api/account/change-password" method="post" className="stack">
          <input type="hidden" name="csrf" value={csrf} />
          <div className="field">
            <label htmlFor="currentPassword">סיסמה נוכחית</label>
            <input className="input" id="currentPassword" type="password" name="currentPassword" autoComplete="current-password" required maxLength={128} />
          </div>
          <PasswordRules />
          <div className="field">
            <label htmlFor="password">סיסמה חדשה</label>
            <input className="input" id="password" type="password" name="password" aria-describedby="password-rules" autoComplete="new-password" minLength={8} maxLength={128} required />
          </div>
          <div className="field">
            <label htmlFor="confirmation">אימות סיסמה</label>
            <input className="input" id="confirmation" type="password" name="confirmation" autoComplete="new-password" minLength={8} maxLength={128} required />
          </div>
          <button className="btn" type="submit">עדכון סיסמה</button>
        </form>
      </section>
    </AppShell>
  );
}
