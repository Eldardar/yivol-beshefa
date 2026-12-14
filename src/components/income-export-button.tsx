"use client";
import { ExcelDownloadButton } from "./export-excel-button";
import { incomeByFarm, incomeTotal, type IncomeShift } from "@/lib/accounting";
import { UNIT_LABEL } from "@/lib/units";
import type { XlsxSheet } from "@/lib/xlsx";

function incomeSheets(shifts: IncomeShift[], label: string): XlsxSheet[] {
  const total = incomeTotal(shifts);
  return [
    {
      name: `הכנסות ${label}`,
      header: ["תאריך", "חקלאי", "חלקה וגידול", "יחידה", "תוצאה סופית", "הכנסה ליחידה", "סה\"כ"],
      rows: shifts.flatMap(s => s.lines.map(l => [{ date: s.date }, s.farmName, s.fieldLabel, UNIT_LABEL[l.unit], l.quantity, l.rate != null ? { money: l.rate } : "לא הוגדר תעריף", l.amount != null ? { money: l.amount } : null])),
      footer: ["סה\"כ הכנסות", null, null, null, null, null, { money: total }],
    },
    {
      name: "לפי חקלאי",
      header: ["חקלאי", "משמרות", "סה\"כ הכנסות"],
      rows: incomeByFarm(shifts).map(f => [f.farmName, f.shifts, { money: f.total }]),
      footer: ["סה\"כ", shifts.length, { money: total }],
    },
  ];
}

export function IncomeExportButton({ shifts, label, fileLabel }: { shifts: IncomeShift[]; label: string; fileLabel: string }) {
  return <ExcelDownloadButton fileName={`הכנסות ${fileLabel}`} sheets={() => incomeSheets(shifts, label)} small={false} />;
}
