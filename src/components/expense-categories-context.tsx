"use client";
import { createContext, useContext } from "react";

// רשימת הקטגוריות מ"הגדרות סביבה", לטופס ההוצאה ולעריכה בתוך הטבלה
const ExpenseCategoriesContext = createContext<string[]>([]);

export function ExpenseCategoriesProvider({ categories, children }: { categories: string[]; children: React.ReactNode }) {
  return <ExpenseCategoriesContext.Provider value={categories}>{children}</ExpenseCategoriesContext.Provider>;
}

export function CategoryOptions({ current, autoHint }: { current?: string | number | null; autoHint?: boolean }) {
  const categories = useContext(ExpenseCategoriesContext);
  // קטגוריה שנמחקה מהרשימה עדיין מוצגת בהוצאה שסווגה בה, כדי שעריכה לא תמחק אותה בשקט
  const extra = typeof current === "string" && current && !categories.includes(current) ? [current] : [];
  return (
    <>
      <option value="">{autoHint ? "סיווג אוטומטי" : "לא נבחר"}</option>
      {[...categories, ...extra].map(name => <option key={name} value={name}>{name}</option>)}
    </>
  );
}
