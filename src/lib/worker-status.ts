// Worker status shown and set on the admin workers page.
// ACTIVE / SEASONAL / COMMUNITY all keep the app open (users.active=1) and are stored in users.worker_category;
// INACTIVE closes the app (users.active=0) and keeps the category, so restoring a worker brings it back.
export const WORKER_STATUSES = ["ACTIVE", "SEASONAL", "COMMUNITY", "INACTIVE"] as const;
export type WorkerStatus = (typeof WORKER_STATUSES)[number];
export type WorkerCategory = "REGULAR" | "SEASONAL" | "COMMUNITY";

export const WORKER_STATUS_LABEL: Record<WorkerStatus, string> = {
  ACTIVE: "פעיל",
  SEASONAL: "עובד עונתי",
  COMMUNITY: "חבר קהילה",
  INACTIVE: "לא פעיל",
};

export function workerStatus(row: { active: number | boolean; worker_category: WorkerCategory | string }): WorkerStatus {
  if (!row.active) return "INACTIVE";
  return row.worker_category === "SEASONAL" ? "SEASONAL" : row.worker_category === "COMMUNITY" ? "COMMUNITY" : "ACTIVE";
}

export function categoryFor(status: Exclude<WorkerStatus, "INACTIVE">): WorkerCategory {
  return status === "ACTIVE" ? "REGULAR" : status;
}
