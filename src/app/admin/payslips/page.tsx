import { AppShell } from "@/components/nav";
import { CalendarMonthNav } from "@/components/calendar-month-nav";
import { PayslipsPanel } from "@/components/payslips-panel";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { HEBREW_MONTHS, jerusalemDate } from "@/lib/dates";
import { PayslipService } from "@/lib/services/payslips";

export const dynamic = "force-dynamic";

const BASE = "/admin/payslips";

// ברירת המחדל: החודש הקודם — תלושים מונפקים אחרי סוף החודש
function resolveMonth(query: { y?: string; m?: string }, today: string): { year: number; month: number } {
  const y = Number(query.y);
  const m = Number(query.m);
  if (Number.isInteger(y) && y >= 2000 && y <= 2100 && Number.isInteger(m) && m >= 1 && m <= 12) return { year: y, month: m };
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

export default async function PayslipsPage({ searchParams }: { searchParams: Promise<{ y?: string; m?: string }> }) {
  const user = await requireAdmin();
  const today = jerusalemDate();
  const { year, month } = resolveMonth(await searchParams, today);
  const period = `${year}-${String(month).padStart(2, "0")}`;
  const service = new PayslipService(db());
  const rows = service.month(period, today);
  const { rates, isDefault } = service.rates(year);

  return (
    <AppShell user={user}>
      <h1>תלושי שכר</h1>
      <p className="muted">
        תלוש לכל מי שעבד/ה במשמרת בחודש: שכר יסוד לפי שעות × שכר מינימום לשעה, והפרש שכר הקבלנות מעליו כבונוס עמידה ביעדים.
        ביטוח לאומי, דמי בריאות ומס הכנסה (מצטבר) מחושבים לפי שיעורי השנה; ניכוי המגורים לפי הלילות בכפר.
      </p>
      <div className="table-toolbar">
        <CalendarMonthNav year={year} month={month} basePath={`${BASE}?view=month`} />
      </div>
      <PayslipsPanel
        csrf={await csrfValue()}
        period={period}
        monthLabel={`${HEBREW_MONTHS[month - 1]} ${year}`}
        rows={rows}
        employer={service.employer()}
        rates={rates}
        ratesAreDefault={isDefault}
      />
    </AppShell>
  );
}
