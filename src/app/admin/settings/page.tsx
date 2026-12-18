import { AppShell } from "@/components/nav";
import { ExpenseCategoriesEditor } from "@/components/expense-categories-editor";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { ExpenseCategoryService } from "@/lib/services/expense-categories";

export const dynamic = "force-dynamic";

// הגדרות שמשותפות לכל המערכת ולכל המנהלים — בנפרד מ"החשבון שלי", שבו ההגדרות האישיות
export default async function EnvironmentSettings() {
  const user = await requireAdmin();
  const csrf = await csrfValue();
  const categories = new ExpenseCategoryService(db()).list();

  return (
    <AppShell user={user}>
      <h1>הגדרות סביבה</h1>
      <p className="muted">הגדרות שמשותפות לכל המנהלים וחלות על כל המערכת.</p>
      <section className="card" id="expense-categories">
        <h2>קטגוריות הוצאה</h2>
        <p className="muted">
          כל הוצאה שנקלטת מצילום או מקובץ מסווגת אוטומטית לאחת הקטגוריות ברשימה, וכך גם הוצאה ידנית שנשמרה בלי קטגוריה.
          קטגוריה שמסתיימת ב-* משמשת כשהפרטים במסמך לא מספיקים לסיווג מדויק. מחיקת קטגוריה לא משנה הוצאות שכבר סווגו בה.
        </p>
        <ExpenseCategoriesEditor csrf={csrf} categories={categories} />
      </section>
    </AppShell>
  );
}
