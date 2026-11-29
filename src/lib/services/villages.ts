import type Database from "better-sqlite3";
import { villageSchema } from "@/lib/schemas";
import type { Coordinates } from "@/lib/geo";
import { jerusalemDate } from "@/lib/dates";

export type VillageInput = { name: unknown; description: unknown; location: unknown; sleepingOptions: unknown; availableMonths: unknown };

const GUEST_SET="guest_published=?,guest_description=?,guest_price_per_person=?,guest_units=?,guest_max_people=?,guest_second_night_free=?";
type GuestFields={guestPublished:boolean;guestDescription:string;guestPrice:number|null;guestUnits:number|null;guestMaxPeople:number|null;guestSecondNightFree:boolean};
// Unpublished options keep their guest values, so ticking "publish" again restores them.
const guestValues=(o:GuestFields)=>[o.guestPublished?1:0,o.guestDescription,o.guestPrice,o.guestUnits,o.guestMaxPeople,o.guestSecondNightFree?1:0] as const;

export class VillageService {
  constructor(private readonly db: Database.Database) {}

  /** Creates a village (villageId null) or updates it, syncing its sleeping options and available months. */
  save(actorId:number, villageId:number|null, raw:VillageInput, coordinates:Coordinates|null=null):number {
    const actor=this.db.prepare("SELECT role,active FROM users WHERE id=?").get(actorId) as {role:string;active:number}|undefined;
    if(!actor?.active || actor.role!=="ADMIN") throw new Error("אין הרשאה");
    const input=villageSchema.parse(raw);
    return this.db.transaction(()=>{
      let id:number;
      if(villageId===null){
        id=Number(this.db.prepare("INSERT INTO villages(name,description,location,latitude,longitude) VALUES(?,?,?,?,?)").run(input.name,input.description,input.location,coordinates?.latitude??null,coordinates?.longitude??null).lastInsertRowid);
      }else{
        const result=this.db.prepare("UPDATE villages SET name=?,description=?,location=?,latitude=?,longitude=? WHERE id=?").run(input.name,input.description,input.location,coordinates?.latitude??null,coordinates?.longitude??null,villageId);
        if(result.changes!==1) throw new Error("הכפר לא נמצא");
        id=villageId;
      }

      const existing=new Set((this.db.prepare("SELECT id FROM village_sleeping_options WHERE village_id=?").all(id) as Array<{id:number}>).map(row=>row.id));
      const kept=new Set<number>();
      for(const option of input.sleepingOptions){
        if(option.id!==null){
          if(!existing.has(option.id)) throw new Error("אפשרות הלינה לא נמצאה");
          this.db.prepare(`UPDATE village_sleeping_options SET name=?,description=?,cost_per_day=?,${GUEST_SET} WHERE id=? AND village_id=?`).run(option.name,option.description,option.costPerDay,...guestValues(option),option.id,id);
          kept.add(option.id);
        }else{
          this.db.prepare("INSERT INTO village_sleeping_options(village_id,name,description,cost_per_day,guest_published,guest_description,guest_price_per_person,guest_units,guest_max_people,guest_second_night_free) VALUES(?,?,?,?,?,?,?,?,?,?)").run(id,option.name,option.description,option.costPerDay,...guestValues(option));
        }
      }
      const upcoming=this.db.prepare("SELECT COUNT(*) n FROM guest_bookings WHERE sleeping_option_id=? AND status IN ('PENDING','CONFIRMED') AND check_out>?");
      for(const optionId of existing) if(!kept.has(optionId)){
        if((upcoming.get(optionId,jerusalemDate()) as {n:number}).n>0) throw new Error("לא ניתן למחוק אפשרות לינה שיש לה הזמנות אורחים פעילות. אפשר להסיר את הסימון לפרסום לאורחים במקום");
        this.db.prepare("DELETE FROM village_sleeping_options WHERE id=?").run(optionId);
      }

      this.db.prepare("DELETE FROM village_available_months WHERE village_id=?").run(id);
      for(const month of input.availableMonths) this.db.prepare("INSERT INTO village_available_months(village_id,month) VALUES(?,?)").run(id,month);

      this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(actorId,villageId===null?"CREATE":"UPDATE","VILLAGE",id);
      return id;
    }).immediate();
  }
}
