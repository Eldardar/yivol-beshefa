import type { AppDb } from "@/lib/db";
import { farmSchema, pickerCreateSchema, plantationFieldSchema, userUpdateSchema, vehicleSchema } from "@/lib/schemas";
import { generateInitialPassword, hashPassword } from "@/lib/security";
import { chooseCoordinates, isMapsLink, type Coordinates, type CoordinatesEntry } from "@/lib/geo";
import type { Unit } from "@/lib/units";

// Creating and editing the admin's resources (farms, plantation fields, vehicles, workers). Shared by the admin
// pages (/api/actions, /api/admin/users) and the admin MCP connector, so both validate and audit the same way.

export const UNRESOLVED_LOCATION_WARNING = "לא ניתן היה לחלץ קואורדינטות מקישור המיקום";
type StoredLocation = { location: string; latitude: number | null; longitude: number | null };

function locationWarning(location: string, coordinates: Coordinates | null): string {
  return isMapsLink(location) && !coordinates ? UNRESOLVED_LOCATION_WARNING : "";
}

export class ResourceService {
  constructor(private readonly db: AppDb) {}

  private assertAdmin(actorId: number) {
    const actor = this.db.prepare("SELECT role,active FROM users WHERE id=?").get(actorId) as { role: string; active: number } | undefined;
    if (!actor?.active || actor.role !== "ADMIN") throw new Error("אין הרשאה");
  }
  private audit(actorId: number, action: "CREATE" | "UPDATE", entity: string, id: number) {
    this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(actorId, action, entity, id);
  }
  private saveCompanyRates(fieldId: number, rates: Array<{ unit: Unit; rateNis: number }>) {
    this.db.prepare("DELETE FROM field_company_rates WHERE field_id=?").run(fieldId);
    const insert = this.db.prepare("INSERT INTO field_company_rates(field_id,unit,rate_nis) VALUES(?,?,?)");
    for (const r of rates) insert.run(fieldId, r.unit, r.rateNis);
  }

  createFarm(actorId: number, raw: unknown): number {
    const input = farmSchema.parse(raw);
    this.assertAdmin(actorId);
    return this.db.transaction(() => {
      const id = Number(this.db.prepare("INSERT INTO farms(name,contact_person,phone,address,navigation_link,notes,email) VALUES(?,?,?,?,?,?,?)").run(input.name, input.contactPerson, input.phone, input.address, input.navigationUrl || null, input.notes, input.email).lastInsertRowid);
      this.audit(actorId, "CREATE", "FARM", id);
      return id;
    })();
  }

  updateFarm(actorId: number, farmId: number, raw: unknown): void {
    const input = farmSchema.parse(raw);
    this.assertAdmin(actorId);
    this.db.transaction(() => {
      const result = this.db.prepare("UPDATE farms SET name=?,contact_person=?,phone=?,address=?,navigation_link=?,notes=?,email=? WHERE id=?").run(input.name, input.contactPerson, input.phone, input.address, input.navigationUrl || null, input.notes, input.email, farmId);
      if (result.changes !== 1) throw new Error("החקלאי לא נמצא");
      this.audit(actorId, "UPDATE", "FARM", farmId);
    })();
  }

  /** Returns the new field's id and a warning when a maps link gave no coordinates. Typed coordinates win over the link. */
  async createField(actorId: number, raw: unknown, typedCoordinates?: CoordinatesEntry): Promise<{ id: number; warning: string }> {
    const input = plantationFieldSchema.parse(raw);
    this.assertAdmin(actorId);
    const coordinates = await chooseCoordinates(undefined, input.location, typedCoordinates);
    const id = this.db.transaction(() => {
      const farm = this.db.prepare("SELECT active FROM farms WHERE id=?").get(input.farmId) as { active: number } | undefined;
      if (!farm?.active) throw new Error("החקלאי אינו פעיל");
      const fieldId = Number(this.db.prepare("INSERT INTO plantation_fields(farm_id,name,fruit_type,fruit_subtype,size,location,latitude,longitude,details) VALUES(?,?,?,?,?,?,?,?,?)").run(input.farmId, input.name, input.fruitType, input.fruitSubtype, input.size, input.location, coordinates?.latitude ?? null, coordinates?.longitude ?? null, input.details).lastInsertRowid);
      this.saveCompanyRates(fieldId, input.companyRates);
      this.audit(actorId, "CREATE", "PLANTATION_FIELD", fieldId);
      return fieldId;
    })();
    return { id, warning: locationWarning(input.location, coordinates) };
  }

  /** The field stays on its farm (farmId must match). Returns a warning when a maps link gave no coordinates. */
  async updateField(actorId: number, fieldId: number, raw: unknown, typedCoordinates?: CoordinatesEntry): Promise<{ warning: string }> {
    const input = plantationFieldSchema.parse(raw);
    this.assertAdmin(actorId);
    const previous = this.db.prepare("SELECT location,latitude,longitude FROM plantation_fields WHERE id=? AND farm_id=?").get(fieldId, input.farmId) as StoredLocation | undefined;
    const coordinates = await chooseCoordinates(previous, input.location, typedCoordinates);
    this.db.transaction(() => {
      const result = this.db.prepare("UPDATE plantation_fields SET name=?,fruit_type=?,fruit_subtype=?,size=?,location=?,latitude=?,longitude=?,details=? WHERE id=? AND farm_id=?").run(input.name, input.fruitType, input.fruitSubtype, input.size, input.location, coordinates?.latitude ?? null, coordinates?.longitude ?? null, input.details, fieldId, input.farmId);
      if (result.changes !== 1) throw new Error("החלקה לא נמצאה");
      this.saveCompanyRates(fieldId, input.companyRates);
      this.audit(actorId, "UPDATE", "PLANTATION_FIELD", fieldId);
    })();
    return { warning: locationWarning(input.location, coordinates) };
  }

  createVehicle(actorId: number, raw: unknown): number {
    const input = vehicleSchema.parse(raw);
    this.assertAdmin(actorId);
    return this.db.transaction(() => {
      const id = Number(this.db.prepare("INSERT INTO vehicles(number,name,fuel_consumption,notes) VALUES(?,?,?,?)").run(input.number, input.name, input.fuelConsumption, input.notes).lastInsertRowid);
      this.audit(actorId, "CREATE", "VEHICLE", id);
      return id;
    })();
  }

  updateVehicle(actorId: number, vehicleId: number, raw: unknown): void {
    const input = vehicleSchema.parse(raw);
    this.assertAdmin(actorId);
    this.db.transaction(() => {
      const result = this.db.prepare("UPDATE vehicles SET number=?,name=?,fuel_consumption=?,notes=? WHERE id=?").run(input.number, input.name, input.fuelConsumption, input.notes, vehicleId);
      if (result.changes !== 1) throw new Error("הרכב לא נמצא");
      this.audit(actorId, "UPDATE", "VEHICLE", vehicleId);
    })();
  }

  /** Creates an active picker who must change the password on first login. Returns the id and the one-time initial password. */
  async createPicker(actorId: number, raw: unknown): Promise<{ id: number; initialPassword: string }> {
    const input = pickerCreateSchema.parse(raw);
    this.assertAdmin(actorId);
    const password = generateInitialPassword();
    const hash = await hashPassword(password);
    try {
      const id = this.db.transaction(() => {
        const userId = Number(this.db.prepare("INSERT INTO users(name,email,phone,national_id,notes,role,password_hash,active,must_change_password) VALUES(?,?,?,?,?,'PICKER',?,1,1)").run(input.name, input.email, input.phone, input.nationalId, input.notes, hash).lastInsertRowid);
        this.audit(actorId, "CREATE", "USER", userId);
        return userId;
      })();
      return { id, initialPassword: password };
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) throw new Error("תעודת הזהות או הדוא״ל כבר קיימים");
      throw error;
    }
  }

  updateUser(actorId: number, targetId: number, raw: unknown): void {
    const input = userUpdateSchema.parse(raw);
    this.assertAdmin(actorId);
    try {
      this.db.transaction(() => {
        const target = this.db.prepare("SELECT role FROM users WHERE id=?").get(targetId) as { role: string } | undefined;
        if (!target) throw new Error("המשתמש לא נמצא");
        if (target.role === "PICKER" && !input.nationalId) throw new Error("תעודת זהות נדרשת");
        const result = this.db.prepare("UPDATE users SET name=?,email=?,phone=?,national_id=?,notes=? WHERE id=?").run(input.name, input.email, input.phone, input.nationalId || null, input.notes, targetId);
        if (result.changes !== 1) throw new Error("המשתמש לא נמצא");
        this.audit(actorId, "UPDATE", "USER", targetId);
      })();
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) throw new Error("תעודת הזהות או הדוא״ל כבר קיימים");
      throw error;
    }
  }
}
