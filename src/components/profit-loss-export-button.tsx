"use client";
import { ExcelDownloadButton } from "./export-excel-button";
import { shareOfRevenue, type StatementRow } from "@/lib/accounting";
import type { XlsxCell, XlsxSheet } from "@/lib/xlsx";

const BOLD_KINDS = new Set(["line", "section", "subtotal", "total"]);

function pct(amount: number | null, revenue: number | null, kind: string): XlsxCell {
  if (kind === "detail" || amount == null || revenue == null) return null;
  const share = shareOfRevenue(amount, revenue);
  return share == null ? null : { percent: share };
}

function statementSheet(rows: StatementRow[], periodLabel: string, priorLabel: string | null, revenue: number, priorRevenue: number | null): XlsxSheet {
  const withPrior = priorLabel != null;
  return {
    name: "דוח רווח והפסד",
    title: ["יבול בשפע", "דוח רווח והפסד", `לתקופה: ${periodLabel}`, "סכומים בש\"ח, ללא מע\"מ · בלתי מבוקר", ""],
    header: ["", "באור", periodLabel, "% מההכנסות", ...(withPrior ? [priorLabel, "% מההכנסות"] : [])],
    rows: rows.map(row => [
      row.kind === "detail" ? `    ${row.label}` : row.label,
      row.note ?? null,
      row.current == null ? null : { amount: row.current },
      pct(row.current, revenue, row.kind),
      ...(withPrior ? [row.prior == null ? null : { amount: row.prior }, pct(row.prior, priorRevenue, row.kind)] : []),
    ]),
    boldRows: rows.flatMap((row, i) => (BOLD_KINDS.has(row.kind) ? [i] : [])),
  };
}

const NOTES_SHEET = (notes: string[]): XlsxSheet => ({
  name: "ביאורים",
  header: ["באור", "תיאור"],
  rows: notes.map((note, i) => [i + 1, note]),
});

export function ProfitLossExportButton({ rows, periodLabel, priorLabel, revenue, priorRevenue, fileLabel, notes }: { rows: StatementRow[]; periodLabel: string; priorLabel: string | null; revenue: number; priorRevenue: number | null; fileLabel: string; notes: string[] }) {
  return <ExcelDownloadButton fileName={`דוח רווח והפסד ${fileLabel}`} sheets={() => [statementSheet(rows, periodLabel, priorLabel, revenue, priorRevenue), NOTES_SHEET(notes)]} small={false} />;
}
