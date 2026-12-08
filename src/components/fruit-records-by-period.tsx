"use client";
import { useState } from "react";
import { FruitTopResultsCard, type WorkerRef } from "./fruit-top-results";
import type { PublicFruitTopResults } from "@/lib/shifts-data";
import { playRandomFunnySound } from "@/lib/funny-sounds";

type Period = "month" | "year";
const PERIODS: Array<{ key: Period; label: string }> = [
  { key: "month", label: "החודש" },
  { key: "year", label: "השנה" }
];

// Per-fruit records cards, each with its own monthly/annual toggle.
export function FruitRecordsByPeriod({
  byPeriod,
  workers
}: {
  byPeriod: Record<Period, PublicFruitTopResults[]>;
  workers: WorkerRef[];
}) {
  const workersById = new Map(workers.map(worker => [worker.id, worker]));
  // This year's fruit types cover this month's; a fruit with no results this year gets no card.
  const fruitTypes = byPeriod.year.map(fruit => fruit.fruitType);
  if (fruitTypes.length === 0) return null;
  return (
    <div className="fruit-records">
      {fruitTypes.map(fruitType => (
        <FruitCard key={fruitType} fruitType={fruitType} byPeriod={byPeriod} workersById={workersById} />
      ))}
    </div>
  );
}

function FruitCard({
  fruitType,
  byPeriod,
  workersById
}: {
  fruitType: string;
  byPeriod: Record<Period, PublicFruitTopResults[]>;
  workersById: Map<number, WorkerRef>;
}) {
  // Opens on this month, or on this year when the month has no results yet.
  const hasMonthResults = byPeriod.month.some(fruit => fruit.fruitType === fruitType && fruit.results.length > 0);
  const [period, setPeriod] = useState<Period>(hasMonthResults ? "month" : "year");
  const results = byPeriod[period].find(fruit => fruit.fruitType === fruitType)?.results ?? [];
  return (
    <FruitTopResultsCard
      fruitType={fruitType}
      results={results}
      workersById={workersById}
      rangeLabel={PERIODS.find(p => p.key === period)!.label}
      onSelectWorker={playRandomFunnySound}
      controls={
        <div className="tabs" role="tablist" aria-label={`טווח זמן · ${fruitType}`}>
          {PERIODS.map(p => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={p.key === period}
              className={`tab${p.key === period ? " is-active" : ""}`}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
      }
    />
  );
}
