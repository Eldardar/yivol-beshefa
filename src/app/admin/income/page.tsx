import { AppShell } from "@/components/nav";
import { PeriodControl, PeriodTabs } from "@/components/period-nav";
import { IncomeByFarmTable, IncomeSummary, IncomeTable } from "@/components/income-table";
import { IncomeExportButton } from "@/components/income-export-button";
import { db, requireAdmin } from "@/lib/server";
import { jerusalemDate } from "@/lib/dates";
import { resolvePeriod } from "@/lib/period";
import { IncomeService } from "@/lib/services/income";

export const dynamic = "force-dynamic";

export default async function Income({ searchParams }: { searchParams: Promise<{ view?: string; y?: string; m?: string; from?: string; to?: string }> }) {
  const user = await requireAdmin();
  const period = resolvePeriod(await searchParams, jerusalemDate(), { defaultView: "month" });
  const shifts = new IncomeService(db()).list(period.range);

  return (
    <AppShell user={user}>
      <h1>הכנסות</h1>
      <p className="muted">הכנסת החברה ממשמרות שנסגרו: התוצאה הסופית שהוזנה בסיום המשמרת × הכנסת החברה ליחידה בחלקה.</p>
      <PeriodTabs period={period} basePath="/admin/income" label="תקופת ההכנסות" />
      <div className="table-toolbar">
        <PeriodControl period={period} basePath="/admin/income" />
        <div className="expenses-actions">
          {shifts.length > 0 && <IncomeExportButton shifts={shifts} label={period.label} fileLabel={period.fileLabel} />}
        </div>
      </div>
      <IncomeSummary shifts={shifts} label={period.label} />
      <IncomeByFarmTable shifts={shifts} />
      <IncomeTable shifts={shifts} />
    </AppShell>
  );
}
