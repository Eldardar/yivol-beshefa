import { AppShell } from "@/components/nav";
import { PeriodControl, PeriodTabs } from "@/components/period-nav";
import { ProfitLossStatement } from "@/components/profit-loss-statement";
import { ProfitLossExportButton } from "@/components/profit-loss-export-button";
import { db, requireAdmin } from "@/lib/server";
import { jerusalemDate } from "@/lib/dates";
import { resolvePeriod } from "@/lib/period";
import { buildProfitAndLoss, comparativePeriod, statementNotes, statementRows } from "@/lib/accounting";
import { IncomeService } from "@/lib/services/income";
import { ExpenseService } from "@/lib/services/expenses";
import { PayrollService } from "@/lib/services/payroll";

export const dynamic = "force-dynamic";

export default async function ProfitAndLossPage({ searchParams }: { searchParams: Promise<{ view?: string; y?: string; m?: string; from?: string; to?: string }> }) {
  const user = await requireAdmin();
  const today = jerusalemDate();
  const period = resolvePeriod(await searchParams, today, { defaultView: "month" });
  const income = new IncomeService(db());
  const expenses = new ExpenseService(db());
  const payroll = new PayrollService(db());

  const current = buildProfitAndLoss(income.list(period.range), expenses.list(period.range), payroll.summary(today, period.range));
  const comparison = comparativePeriod(period);
  const prior = comparison ? buildProfitAndLoss(income.list(comparison.range), expenses.list(comparison.range), payroll.summary(today, comparison.range)) : null;
  const rows = statementRows(current, prior);
  const priorLabel = comparison?.label ?? null;

  return (
    <AppShell user={user}>
      <h1>דוח רווח והפסד</h1>
      <PeriodTabs period={period} basePath="/admin/profit-and-loss" label="תקופת הדוח" />
      <div className="table-toolbar">
        <PeriodControl period={period} basePath="/admin/profit-and-loss" />
        <div className="expenses-actions">
          <ProfitLossExportButton rows={rows} periodLabel={period.label} priorLabel={priorLabel} revenue={current.revenue} priorRevenue={prior?.revenue ?? null} fileLabel={period.fileLabel} notes={statementNotes(current)} />
        </div>
      </div>
      <ProfitLossStatement rows={rows} current={current} prior={prior} periodLabel={period.label} priorLabel={priorLabel} />
    </AppShell>
  );
}
