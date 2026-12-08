import type Sqlite from "better-sqlite3";
import { AdminService } from "@/lib/services/admin";
import { employeeGoalProgress } from "@/lib/employee-goal-progress";
import { formatHebrewShortDate } from "@/lib/dates";
import { GoalProgressList } from "./goal-progress-list";

// The personal goal an admin set for this worker, shown until the goal's period ends.
export function EmployeeGoalCard({ database, userId, today }: { database: Sqlite.Database; userId: number; today: string }) {
  const goal = new AdminService(database).employeeGoal(userId);
  if (!goal || goal.endDate < today) return null;
  return (
    <section className="card stack">
      <h2>{`${goal.name || "היעד האישי שלי"} · ${formatHebrewShortDate(goal.startDate)}–${formatHebrewShortDate(goal.endDate)}`}</h2>
      <GoalProgressList startDate={goal.startDate} endDate={goal.endDate} today={today} progress={employeeGoalProgress(database, today, userId, goal)} />
    </section>
  );
}
