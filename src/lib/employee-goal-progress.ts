import "server-only";
import type Database from "better-sqlite3";
import { getWorkerAmounts } from "./shifts-data";
import { UNITS } from "./units";
import type { EmployeeGoal } from "./services/admin";
import type { GoalProgress } from "@/components/goal-progress-list";

// A worker's progress toward their personal goal: their own results within the goal's dates (end date inclusive).
export function employeeGoalProgress(database: Database.Database, today: string, userId: number, goal: EmployeeGoal): GoalProgress[] {
  const [ey, em, ed] = goal.endDate.split("-").map(Number) as [number, number, number];
  const end = new Date(Date.UTC(ey, em - 1, ed + 1)).toISOString().slice(0, 10);
  const done = getWorkerAmounts(database, today, userId, { start: goal.startDate, end });
  return [...goal.goals]
    .sort((a, b) => UNITS.indexOf(a.unit) - UNITS.indexOf(b.unit))
    .map(g => ({ ...g, done: done[g.unit] ?? 0 }));
}
