import Link from "next/link";
import { AppShell } from "@/components/nav";
import { ExpenseCategoriesEditor } from "@/components/expense-categories-editor";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { ExpenseCategoryService } from "@/lib/services/expense-categories";
import { ActionForm } from "@/components/action-form";
import { AdminEmailsField } from "@/components/admin-emails-field";
import { AdminNotificationEmailService, MAX_NOTIFICATION_EMAILS } from "@/lib/services/admin-notification-emails";

export const dynamic = "force-dynamic";

// לשוניות ההגדרות; לשונית חדשה מתווספת כאן ומקבלת תוכן משלה למטה
const TABS = [
  { key: "general", label: "כללי" },
  { key: "financial", label: "פיננסי" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

// הגדרות שמשותפות לכל המערכת ולכל המנהלים — בנפרד מ"החשבון שלי", שבו ההגדרות האישיות
export default async function EnvironmentSettings({ searchParams }: { searchParams: Promise<{ tab?: string; adminEmailsSaved?: string }> }) {
  const user = await requireAdmin();
  const csrf = await csrfValue();
  const { tab, adminEmailsSaved } = await searchParams;
  const active: TabKey = TABS.find(t => t.key === tab)?.key ?? "general";

  return (
    <AppShell user={user}>
      <h1>הגדרות סביבה</h1>
      <p className="muted">הגדרות שמשותפות לכל המנהלים וחלות על כל המערכת.</p>
      <div className="tabs" role="tablist" aria-label="תחומי הגדרות">
        {TABS.map(t => (
          <Link key={t.key} href={`/admin/settings?tab=${t.key}`} role="tab" aria-selected={t.key === active} className={`tab${t.key === active ? " is-active" : ""}`}>
            {t.label}
          </Link>
        ))}
      </div>
      {active === "general" && <GeneralTab csrf={csrf} saved={Boolean(adminEmailsSaved)} />}
      {active === "financial" && <FinancialTab csrf={csrf} />}
    </AppShell>
  );
}

function GeneralTab({ csrf, saved }: { csrf: string; saved: boolean }) {
  const adminEmails = new AdminNotificationEmailService(db()).list();
  return (
    <div className="stack settings-tab-panel" role="tabpanel">
      <section className="card" id="admin-emails">
        <h2>כתובות דוא״ל של מנהלים להתראות</h2>
        <p className="muted">כל הכתובות ברשימה מקבלות בדוא״ל התראות ועדכונים למנהלים: הזמנות אירוח חדשות ופניות חדשות מהאתר. הכתובות לא חייבות להיות של משתמשים באפליקציה.</p>
        {saved && <p className="alert" role="status">רשימת הכתובות נשמרה</p>}
        {adminEmails.length === 0 && <p className="alert" role="status">הרשימה ריקה: אף כתובת לא מקבלת כרגע התראות בדוא״ל (מלבד מנהלים שבחרו לקבל הודעות על הזמנות לכתובת שלהם).</p>}
        <ActionForm className="stack">
          <input type="hidden" name="csrf" value={csrf} />
          <input type="hidden" name="action" value="adminNotificationEmails" />
          <AdminEmailsField key={adminEmails.join(",")} initial={adminEmails} name="notificationEmail" max={MAX_NOTIFICATION_EMAILS} />
          <div><button className="btn">שמירה</button></div>
        </ActionForm>
      </section>
    </div>
  );
}

function FinancialTab({ csrf }: { csrf: string }) {
  const categories = new ExpenseCategoryService(db()).list();
  return (
    <div className="stack settings-tab-panel" role="tabpanel">
      <details className="card status-section settings-section" id="expense-categories">
        <summary>קטגוריות הוצאה ({categories.length})</summary>
        <p className="muted">
          כל הוצאה שנקלטת מצילום או מקובץ מסווגת אוטומטית לאחת הקטגוריות ברשימה, וכך גם הוצאה ידנית שנשמרה בלי קטגוריה.
          קטגוריה שמסתיימת ב-* משמשת כשהפרטים במסמך לא מספיקים לסיווג מדויק. מחיקת קטגוריה לא משנה הוצאות שכבר סווגו בה.
        </p>
        <ExpenseCategoriesEditor csrf={csrf} categories={categories} />
      </details>
    </div>
  );
}
