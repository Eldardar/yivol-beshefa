import { AppShell } from "@/components/nav";
import { WorkersTable, type EmployeeGoalsByUser, type ShiftsByUser, type WorkerRow, type WorkerShiftRow } from "@/components/workers-table";
import { csrfValue, db, requireAdmin } from "@/lib/server";
import { currentJerusalemMonth, jerusalemDate } from "@/lib/dates";
import { AdminService } from "@/lib/services/admin";
import { employeeGoalProgress } from "@/lib/employee-goal-progress";
import type { Unit } from "@/lib/units";

export const dynamic = "force-dynamic";

export default async function Users({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const user = await requireAdmin();
  const csrf = await csrfValue();
  const { saved, error } = await searchParams;
  const database = db();

  const users = database.prepare("SELECT id,name,email,phone,national_id,notes,role,active,worker_category,avatar_version,date_of_birth,favorite_fruit,bank_account_holder,bank_number,bank_name,bank_branch_number,bank_branch_name,bank_account_number,signup_pending,email_verified_at,approved_at FROM users WHERE role='PICKER' ORDER BY signup_pending DESC,id").all() as WorkerRow[];

  const pendingCount = users.filter(row => row.signup_pending).length;
  const today = jerusalemDate();
  const shiftRows = database.prepare(`
    SELECT sp.user_id user_id,s.id id,s.date date,s.start_time start_time,s.end_time end_time,s.status status,f.name farm,pf.fruit_type crop
    FROM shift_pickers sp
    JOIN shifts s ON s.id=sp.shift_id
    JOIN plantation_fields pf ON pf.id=s.plantation_field_id
    JOIN farms f ON f.id=pf.farm_id
    WHERE s.status IN ('PUBLISHED','COMPLETED','CANCELLED')
    ORDER BY s.date DESC,s.start_time DESC
  `).all() as Array<Omit<WorkerShiftRow, "lines"> & { user_id: number }>;

  const quantityRows = database.prepare("SELECT shift_id,user_id,quantity,unit FROM quantities").all() as Array<{ shift_id: number; user_id: number; quantity: number; unit: Unit }>;
  const linesByShiftUser = new Map<string, Array<{ quantity: number; unit: Unit }>>();
  for (const q of quantityRows) {
    const key = `${q.shift_id}:${q.user_id}`;
    const arr = linesByShiftUser.get(key) ?? [];
    arr.push({ quantity: q.quantity, unit: q.unit });
    linesByShiftUser.set(key, arr);
  }

  const shiftsByUser: ShiftsByUser = {};
  for (const { user_id, ...shift } of shiftRows) {
    const bucket = (shiftsByUser[user_id] ??= { past: [], future: [] });
    const row: WorkerShiftRow = { ...shift, lines: linesByShiftUser.get(`${shift.id}:${user_id}`) ?? [] };
    if (shift.date < today || shift.status !== "PUBLISHED") bucket.past.push(row); else bucket.future.push(row);
  }
  for (const bucket of Object.values(shiftsByUser)) bucket.future.reverse();

  const goals: EmployeeGoalsByUser = {};
  for (const [userId, goal] of Object.entries(new AdminService(database).employeeGoals()))
    goals[Number(userId)] = { name: goal.name, startDate: goal.startDate, endDate: goal.endDate, progress: employeeGoalProgress(database, today, Number(userId), goal) };
  // A new goal defaults to the current month.
  const month = currentJerusalemMonth();
  const [my, mm] = month.end.split("-").map(Number) as [number, number];
  const goalContext = { goals, today, defaultDates: { startDate: month.start, endDate: new Date(Date.UTC(my, mm - 1, 0)).toISOString().slice(0, 10) } };

  return (
    <AppShell user={user}>
      <h1>ניהול עובדים</h1>
      {saved && <p className="alert" role="status">הפעולה הושלמה</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {pendingCount > 0 && (
        <p className="alert pending-banner" role="status">
          <span><strong>{pendingCount === 1 ? "עובד אחד ממתין" : `${pendingCount} עובדים ממתינים`} לאישור הרשמה.</strong> הם מופיעים בראש הטבלה; החשבון נפתח לאחר אישורך ואימות הדוא״ל.</span>
        </p>
      )}
      <section className="card">
        <WorkersTable users={users} shiftsByUser={shiftsByUser} csrf={csrf} currentUserId={user.id} goalContext={goalContext} />
      </section>
    </AppShell>
  );
}
