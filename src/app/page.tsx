import Link from "next/link";
import { AppShell } from "@/components/nav";
import { OnboardingChecklist } from "@/components/onboarding";
import { csrfValue, db, requireUser } from "@/lib/server";
import { currentJerusalemMonth, currentJerusalemYear, formatHebrewDate, formatHebrewShortDate, jerusalemDate, jerusalemHour, jerusalemInstant, timeOfDayGreeting, timeOfDayWish } from "@/lib/dates";
import { PickerService } from "@/lib/services/picker";
import { AvatarService } from "@/lib/services/avatars";
import { DayCheckIn } from "@/components/day-checkin";
import { HeroGallery } from "@/components/hero-gallery";
import { SiteContentService } from "@/lib/services/site-content";
import { galleryPhotoUrl } from "@/lib/site-content";
import { FruitRecordsByPeriod } from "@/components/fruit-records-by-period";
import { getPickedAmountsByFruitType, getTopResultsByFruit, withoutEarnings } from "@/lib/shifts-data";
import { AdminService, type AdminGoal as AdminGoalData } from "@/lib/services/admin";
import { GoalProgressList } from "@/components/goal-progress-list";
import { EmployeeGoalCard } from "@/components/employee-goal-card";
import type Sqlite from "better-sqlite3";
import { AdminGoal } from "@/components/admin-goal";
import { UNITS } from "@/lib/units";

export const dynamic = "force-dynamic";

// Goal progress counts shifts' final results within the goal's dates, the same totals as the harvest report.
function goalProgress(database: Sqlite.Database, today: string, goal: AdminGoalData) {
  const [ey, em, ed] = goal.endDate.split("-").map(Number) as [number, number, number];
  const range = { start: goal.startDate, end: new Date(Date.UTC(ey, em - 1, ed + 1)).toISOString().slice(0, 10) };
  const doneByUnit = new Map<string, number>();
  for (const amounts of Object.values(getPickedAmountsByFruitType(database, today, range)))
    for (const a of amounts) doneByUnit.set(a.unit, (doneByUnit.get(a.unit) ?? 0) + a.quantity);
  return [...goal.goals]
    .sort((a, b) => UNITS.indexOf(a.unit) - UNITS.indexOf(b.unit))
    .map(g => ({ ...g, done: doneByUnit.get(g.unit) ?? 0 }));
}

export default async function Home() {
  const user = await requireUser();
  const database = db();
  const today = jerusalemDate();
  const firstName = user.name.trim().split(/\s+/)[0];

  if (user.role === "ADMIN") {
    const [year, month, day] = today.split("-").map(Number) as [number, number, number];
    const tomorrow = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
    const dayStartUtc = jerusalemInstant(today, "00:00").toISOString().slice(0, 19).replace("T", " ");
    const dayEndUtc = jerusalemInstant(tomorrow, "00:00").toISOString().slice(0, 19).replace("T", " ");
    const stats = {
      // Only regular active workers count here; seasonal workers and community members have the app but aren't counted.
      activePickers: (database.prepare("SELECT count(*) n FROM users WHERE role='PICKER' AND active=1 AND worker_category='REGULAR'").get() as { n: number }).n,
      inactivePickers: (database.prepare("SELECT count(*) n FROM users WHERE role='PICKER' AND active=0 AND signup_pending=0").get() as { n: number }).n,
      totalPickers: (database.prepare("SELECT count(*) n FROM users WHERE role='PICKER'").get() as { n: number }).n,
      shifts: (database.prepare("SELECT count(*) n FROM shifts WHERE status='PUBLISHED' AND date>=?").get(today) as { n: number }).n,
      shiftWorkers: (database.prepare("SELECT count(*) n FROM shift_pickers sp JOIN shifts s ON s.id=sp.shift_id WHERE s.status='PUBLISHED' AND s.date>=?").get(today) as { n: number }).n,
      // Seasonal farmers stay available for shifts but aren't counted as active farmers.
      farms: (database.prepare("SELECT count(*) n FROM farms WHERE active=1 AND farm_category='REGULAR'").get() as { n: number }).n,
      openFarms: (database.prepare("SELECT count(*) n FROM farms WHERE active=1").get() as { n: number }).n,
      journalToday: (database.prepare("SELECT count(*) n FROM journal_entries WHERE created_at>=? AND created_at<?").get(dayStartUtc, dayEndUtc) as { n: number }).n,
    };
    const goal = new AdminService(database).goal(user.id);
    const ownGoalProgress = goal ? goalProgress(database, today, goal) : [];
    // A new goal defaults to the current month.
    const monthRange = currentJerusalemMonth();
    const [my, mm] = monthRange.end.split("-").map(Number) as [number, number];
    const goalDates = goal
      ? { startDate: goal.startDate, endDate: goal.endDate }
      : { startDate: monthRange.start, endDate: new Date(Date.UTC(my, mm - 1, 0)).toISOString().slice(0, 10) };
    const csrf = await csrfValue();
    // Hour-based results aren't records, for the admin either.
    const fruitRecordsByPeriod = {
      month: getTopResultsByFruit(database, today, monthRange, 5, ["HOURS"]),
      year: getTopResultsByFruit(database, today, currentJerusalemYear(), 5, ["HOURS"])
    };
    const workerNames = database.prepare("SELECT id,name,avatar_version FROM users WHERE role='PICKER'").all() as Array<{ id: number; name: string; avatar_version: string | null }>;
    return (
      <AppShell user={user}>
        <section className="hero">
          <h1>שלום {firstName}</h1>
          <p>תמונת מצב תפעולית עדכנית</p>
        </section>
        <div className="kpi-grid">
          <Link className="kpi-card" href="/admin/users">
            <span className="kpi-label">קוטפים פעילים</span>
            <div className="metric">{stats.activePickers}/{stats.totalPickers}</div>
            <span className="kpi-sublabel">{stats.inactivePickers} נשברו</span>
          </Link>
          <Link className="kpi-card" href="/admin/shifts">
            <span className="kpi-label">משמרות קרובות</span>
            <div className="metric">
              {stats.shifts} <span className="kpi-sublabel">({stats.shiftWorkers} עובדים)</span>
            </div>
          </Link>
          <Link className="kpi-card" href="/admin/resources">
            <span className="kpi-label">חקלאים פעילים</span>
            <div className="metric">{stats.farms}/{stats.openFarms}</div>
            <span className="kpi-sublabel">{stats.openFarms - stats.farms} עונתיים</span>
          </Link>
          <article className="kpi-card">
            <span className="kpi-label">מחשבות שנכתבו היום</span>
            <div className="metric">{stats.journalToday}</div>
          </article>
        </div>
        <AdminGoal {...goalDates} name={goal?.name ?? ""} showToWorkers={goal?.showToWorkers ?? false} today={today} progress={ownGoalProgress} csrf={csrf} />
        <FruitRecordsByPeriod byPeriod={fruitRecordsByPeriod} workers={workerNames} />
        <div className="game-link">
          <Link href="/game" className="btn secondary">למשחק</Link>
        </div>
      </AppShell>
    );
  }

  const next = database
    .prepare(
      `SELECT s.id,s.date,s.start_time,s.end_time,f.name farm,pf.fruit_type FROM shift_pickers sp
       JOIN shifts s ON s.id=sp.shift_id JOIN plantation_fields pf ON pf.id=s.plantation_field_id JOIN farms f ON f.id=pf.farm_id
       WHERE sp.user_id=? AND s.status='PUBLISHED' AND s.date>=? ORDER BY s.date LIMIT 1`
    )
    .get(user.id, today) as { id: number; date: string; start_time: string; end_time: string; farm: string; fruit_type: string } | undefined;

  const personalDetails = new PickerService(database).personalDetails(user.id);
  const profileComplete = Boolean(personalDetails?.dateOfBirth) && Boolean(personalDetails?.favoriteFruit?.trim());
  const hasAvatar = Boolean(new AvatarService(database).version(user.id));
  const pushEnabled = (database.prepare("SELECT count(*) n FROM push_subscriptions WHERE user_id=?").get(user.id) as { n: number }).n > 0;
  const hasAvailability = (database.prepare("SELECT count(*) n FROM availability WHERE user_id=?").get(user.id) as { n: number }).n > 0;
  const onboardingSteps = [
    { key: "profile", title: "מילוי פרטים אישיים", description: "השלימו תאריך לידה ופרי אהוב בעמוד החשבון שלכם", href: "/account", done: profileComplete },
    { key: "avatar", title: "הוספת תמונת פרופיל", description: "העלו תמונה שלכם בעמוד החשבון כדי שהצוות יזהה אתכם", href: "/account#avatar", done: hasAvatar },
    { key: "push", title: "הפעלת התראות דחיפה", description: "קבלו התראה במכשיר בכל פעם שאתם משובצים למשמרת", href: "/notifications", done: pushEnabled },
    { key: "availability", title: "עדכון זמינות", description: "דווחו זמינות ליום אחד לפחות מתוך 60 הימים הקרובים", href: "/availability", done: hasAvailability },
  ];

  const hour = jerusalemHour();
  const greeting = timeOfDayGreeting(hour);
  const wish = timeOfDayWish(hour);
  const csrf = await csrfValue();
  // Fruit types of the worker's past shifts, most recent first — their last shift's fruit leads the records.
  const recentFruitTypes = (database
    .prepare(
      `SELECT pf.fruit_type FROM shift_pickers sp
       JOIN shifts s ON s.id=sp.shift_id JOIN plantation_fields pf ON pf.id=s.plantation_field_id
       WHERE sp.user_id=? AND s.status IN ('PUBLISHED','COMPLETED') AND s.date<=?
       GROUP BY pf.fruit_type ORDER BY MAX(s.date || ' ' || s.start_time) DESC`
    )
    .all(user.id, today) as Array<{ fruit_type: string }>).map(r => r.fruit_type);
  const fruitRank = (fruitType: string) => {
    const i = recentFruitTypes.indexOf(fruitType);
    return i === -1 ? recentFruitTypes.length : i;
  };
  // Only fruit types that were picked in some shift this month get a records table.
  const workerMonth = currentJerusalemMonth();
  const monthFruitTypes = new Set((database
    .prepare(
      `SELECT DISTINCT pf.fruit_type FROM shifts s JOIN plantation_fields pf ON pf.id=s.plantation_field_id
       WHERE s.status IN ('PUBLISHED','COMPLETED') AND s.date>=? AND s.date<? AND s.date<=?`
    )
    .all(workerMonth.start, workerMonth.end, today) as Array<{ fruit_type: string }>).map(r => r.fruit_type));
  const inMonth = (records: { fruitType: string }) => monthFruitTypes.has(records.fruitType);
  // Hour-based results aren't shown to workers as records.
  // Earnings are stripped here: workers see each other's results, never each other's pay.
  const fruitRecordsByPeriod = {
    month: withoutEarnings(getTopResultsByFruit(database, today, workerMonth, 5, ["HOURS"]).filter(inMonth)),
    year: withoutEarnings(getTopResultsByFruit(database, today, currentJerusalemYear(), 5, ["HOURS"]).filter(inMonth).sort((a, b) => fruitRank(a.fruitType) - fruitRank(b.fruitType)))
  };
  const workerNames = database.prepare("SELECT id,name,avatar_version FROM users WHERE role='PICKER'").all() as Array<{ id: number; name: string; avatar_version: string | null }>;
  const sharedGoals = new AdminService(database).workerVisibleGoals(today).map(g => ({ ...g, progress: goalProgress(database, today, g) }));

  return (
    <AppShell user={user}>
      <section className="hero hero-compact">
        <h1>שלום {firstName}</h1>
        <p>{greeting}</p>
        <DayCheckIn wish={wish} csrf={csrf} />
      </section>
      <OnboardingChecklist steps={onboardingSteps} />
      {next ? (
        <Link href="/assignments" className="card next-shift-card">
          <p>{`השיבוץ הבא: ${formatHebrewDate(next.date)} · ${next.start_time}–${next.end_time} · ${next.farm}`}</p>
        </Link>
      ) : (
        <p>אין שיבוצים קרובים</p>
      )}
      <EmployeeGoalCard database={database} userId={user.id} today={today} />
      {sharedGoals.map((g, i) => (
        <section key={i} className="card stack">
          <h2>{`${g.name || "היעד שלנו"} · ${formatHebrewShortDate(g.startDate)}–${formatHebrewShortDate(g.endDate)}`}</h2>
          <GoalProgressList startDate={g.startDate} endDate={g.endDate} today={today} progress={g.progress} />
        </section>
      ))}
      <HeroGallery images={new SiteContentService(database).listPhotos().map(photo => ({ src: galleryPhotoUrl(photo), alt: "" }))} />
      <FruitRecordsByPeriod byPeriod={fruitRecordsByPeriod} workers={workerNames} />
      <div className="game-link">
        <Link href="/journal" className="btn secondary">יומן אישי</Link>
        <Link href="/game" className="btn secondary">למשחק</Link>
      </div>
    </AppShell>
  );
}
