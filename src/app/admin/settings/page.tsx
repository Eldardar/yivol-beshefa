import Link from "next/link";
import { AppShell } from "@/components/nav";
import { ExpenseCategoriesEditor } from "@/components/expense-categories-editor";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { ExpenseCategoryService } from "@/lib/services/expense-categories";

export const dynamic = "force-dynamic";

// לשוניות ההגדרות; לשונית חדשה מתווספת כאן ומקבלת תוכן משלה למטה
const TABS = [{ key: "financial", label: "פיננסי" }] as const;
type TabKey = (typeof TABS)[number]["key"];

// הגדרות שמשותפות לכל המערכת ולכל המנהלים — בנפרד מ"החשבון שלי", שבו ההגדרות האישיות
export default async function EnvironmentSettings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireAdmin();
  const csrf = await csrfValue();
  const { tab } = await searchParams;
  const active: TabKey = TABS.find(t => t.key === tab)?.key ?? "financial";
  const categories = new ExpenseCategoryService(db()).list();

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
      {active === "financial" && (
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
      )}
    </AppShell>
  );
}
