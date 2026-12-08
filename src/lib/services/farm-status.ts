import type Database from "better-sqlite3";
import { AdminService } from "@/lib/services/admin";
import type { FarmStatus } from "@/lib/farm-status";

/** Sets a farmer's status: ACTIVE/SEASONAL keep the farmer available, INACTIVE archives it (same rules as setActive). */
export function setFarmStatus(db: Database.Database, actorId: number, farmId: number, status: FarmStatus): void {
  if (!Number.isSafeInteger(farmId) || farmId < 1) throw new Error("מזהה אינו תקין");
  const farm = db.prepare("SELECT active,farm_category FROM farms WHERE id=?").get(farmId) as { active: number; farm_category: string } | undefined;
  if (!farm) throw new Error("הרשומה לא נמצאה");
  const admin = new AdminService(db);
  if (status === "INACTIVE") {
    if (farm.active) admin.setActive(actorId, "FARM", farmId, false);
    return;
  }
  if (!farm.active) admin.setActive(actorId, "FARM", farmId, true);
  else {
    const actor = db.prepare("SELECT role,active FROM users WHERE id=?").get(actorId) as { role: string; active: number } | undefined;
    if (!actor?.active || actor.role !== "ADMIN") throw new Error("אין הרשאה");
  }
  const category = status === "SEASONAL" ? "SEASONAL" : "REGULAR";
  if (category === farm.farm_category) return;
  db.transaction(() => {
    db.prepare("UPDATE farms SET farm_category=? WHERE id=?").run(category, farmId);
    db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)").run(actorId, "UPDATE", "FARM", farmId, JSON.stringify({ farmCategory: category }));
  })();
}
