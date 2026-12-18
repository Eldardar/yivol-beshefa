import type Database from "better-sqlite3";
import { SchedulingService } from "@/lib/services/scheduling";
import { pushToUsers } from "@/lib/push";
import { sendWhatsAppMessages } from "@/lib/whatsapp";
import { jerusalemInstant } from "@/lib/dates";
import type { Unit } from "@/lib/units";

const transitions:Record<string,Set<string>>={DRAFT:new Set(["PUBLISHED","CANCELLED"]),PUBLISHED:new Set(["COMPLETED","CANCELLED","DRAFT"]),COMPLETED:new Set(),CANCELLED:new Set(["DRAFT"])};

export class ShiftService{
 constructor(private readonly db:Database.Database){}
 private reportUnits(shiftId:number):Unit[]{return (this.db.prepare("SELECT unit FROM shift_goal_units WHERE shift_id=?").all(shiftId) as Array<{unit:Unit}>).map(g=>g.unit);}
 private actor(actorId:number){return this.db.prepare("SELECT id,role,active FROM users WHERE id=?").get(actorId) as {id:number;role:string;active:number}|undefined;}
 transition(actorId:number,shiftId:number,target:"DRAFT"|"PUBLISHED"|"COMPLETED"|"CANCELLED",options?:{allowLeaderConflict?:boolean;results?:Array<{unit:Unit;result:number}>;finish?:{actualStartTime:string;actualEndTime:string;notes:string}}):string[]{
  const actor=this.actor(actorId);if(!actor?.active||actor.role!=="ADMIN")throw new Error("אין הרשאה");
  let pushItems:Array<{userId:number;title:string;body:string;url?:string}>=[];
  let whatsappItems:Array<{to:string;title:string;body:string}>=[];
  const change=this.db.transaction(()=>{
   const shift=this.db.prepare("SELECT id,status,date,start_time,end_time FROM shifts WHERE id=?").get(shiftId) as {id:number;status:string;date:string;start_time:string;end_time:string}|undefined;
   if(!shift)throw new Error("המשמרת לא נמצאה");if(!transitions[shift.status]?.has(target))throw new Error("מעבר מצב אינו תקין");
   if(target==="COMPLETED"){
    const counts=this.db.prepare(`SELECT
      (SELECT count(*) FROM shift_pickers WHERE shift_id=?) assigned,
      (SELECT count(DISTINCT user_id) FROM quantities WHERE shift_id=?) reported,
      (SELECT count(DISTINCT q.user_id) FROM quantities q JOIN shift_pickers sp ON sp.shift_id=q.shift_id AND sp.user_id=q.user_id WHERE q.shift_id=?) matched`).get(shiftId,shiftId,shiftId) as {assigned:number;reported:number;matched:number};
    if(counts.assigned<1||counts.reported!==counts.assigned||counts.matched!==counts.assigned)throw new Error("לא ניתן להשלים משמרת לפני דיווח מלא לכל הקוטפים");
    const goalUnits=(this.db.prepare("SELECT unit FROM shift_goals WHERE shift_id=?").all(shiftId) as Array<{unit:Unit}>).map(g=>g.unit);
    const results=options?.results??[];
    if(results.length!==goalUnits.length||!goalUnits.every(u=>results.some(r=>r.unit===u)))throw new Error("יש להזין תוצאה סופית עבור כל יחידות היעד");
    for(const r of results)if(!Number.isFinite(r.result)||r.result<0||r.result>1_000_000)throw new Error("התוצאה אינה תקינה");
   }
   const warnings=(target==="PUBLISHED"||(shift.status==="CANCELLED"&&target==="DRAFT"))?new SchedulingService(this.db).validateExistingShift(shiftId,options?.allowLeaderConflict):[];
   this.db.prepare("UPDATE shifts SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(target,shiftId);
   if(target==="COMPLETED"){
    const updateActual=this.db.prepare("UPDATE shift_goals SET actual=? WHERE shift_id=? AND unit=?");
    for(const r of options!.results!)updateActual.run(r.result,shiftId,r.unit);
    const finish=options?.finish;
    if(finish)this.db.prepare("UPDATE shifts SET actual_start_time=?,actual_end_time=?,completion_notes=? WHERE id=?").run(finish.actualStartTime,finish.actualEndTime,finish.notes,shiftId);
   }
   let title:string|undefined;
   if(target==="PUBLISHED")title="שיבוץ למשמרת";else if(target==="CANCELLED")title="משמרת בוטלה";else if(shift.status==="PUBLISHED"&&target==="DRAFT")title="פרסום המשמרת נמשך";
   if(title){
    const body=`${shift.date} · ${shift.start_time}–${shift.end_time}`;
    this.db.prepare("INSERT INTO notifications(user_id,title,body) SELECT user_id,?,? FROM shift_pickers WHERE shift_id=?").run(title,body,shiftId);
    const pickers=(this.db.prepare("SELECT sp.user_id,u.phone FROM shift_pickers sp JOIN users u ON u.id=sp.user_id WHERE sp.shift_id=?").all(shiftId) as Array<{user_id:number;phone:string}>);
    const pushBody=target==="PUBLISHED"?"לחץ כדי לקבוע יעד אישי":body;
    const pushUrl=target==="PUBLISHED"?"/assignments":undefined;
    pushItems=pickers.map(p=>({userId:p.user_id,title:title!,body:pushBody,url:pushUrl}));
    whatsappItems=pickers.map(p=>({to:p.phone,title:title!,body}));
   }
   this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)").run(actorId,"TRANSITION","SHIFT",shiftId,JSON.stringify({from:shift.status,to:target}));
   return warnings;
  });
  const warnings=change.immediate();
  if(pushItems.length)void pushToUsers(this.db,pushItems);
  if(whatsappItems.length)void sendWhatsAppMessages(whatsappItems);
  return warnings;
 }
 saveQuantities(actorId:number,shiftId:number,entries:Array<{userId:number;quantity:number;unit:Unit}>,report?:{teamLeaderDetails:string},hours?:Array<{userId:number;startTime:string;endTime:string}>):void{
  const actor=this.actor(actorId);const shift=this.db.prepare("SELECT leader_id,status FROM shifts WHERE id=?").get(shiftId) as {leader_id:number|null;status:string}|undefined;
  if(!actor?.active||!shift)throw new Error("אין הרשאה");if(shift.status!=="PUBLISHED"&&!(shift.status==="COMPLETED"&&actor.role==="ADMIN"))throw new Error("מצב המשמרת אינו מאפשר דיווח");if(actor.role!=="ADMIN"&&shift.leader_id!==actorId)throw new Error("אין הרשאה");
  const assigned=(this.db.prepare("SELECT user_id FROM shift_pickers WHERE shift_id=? ORDER BY user_id").all(shiftId) as Array<{user_id:number}>).map(x=>x.user_id);
  const allowedUnits=this.reportUnits(shiftId);
  const seen=new Map<number,Set<Unit>>();
  for(const entry of entries){
   if(allowedUnits.length>0&&!allowedUnits.includes(entry.unit))throw new Error("ניתן לדווח רק ביחידות המידה שהוגדרו ליעד אישי במשמרת זו");
   if(!Number.isInteger(entry.userId)||!Number.isFinite(entry.quantity)||entry.quantity<0||entry.quantity>1_000_000)throw new Error("כמות אינה תקינה");
   if(!assigned.includes(entry.userId))throw new Error("הקוטף אינו משובץ");
   const units=seen.get(entry.userId)??new Set<Unit>();if(units.has(entry.unit))throw new Error("יחידת מידה כפולה עבור אותו קוטף");units.add(entry.unit);seen.set(entry.userId,units);
  }
  for(const h of hours??[])if(!assigned.includes(h.userId))throw new Error("הקוטף אינו משובץ");
  this.db.transaction(()=>{
   this.db.prepare("DELETE FROM quantities WHERE shift_id=?").run(shiftId);
   const insert=this.db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?)");for(const entry of entries)insert.run(shiftId,entry.userId,entry.quantity,entry.unit,actorId);
   if(report)this.db.prepare("UPDATE shifts SET team_leader_details=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(report.teamLeaderDetails,shiftId);
   const upsertHours=this.db.prepare("INSERT INTO shift_hours(shift_id,user_id,start_time,end_time,updated_by,updated_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(shift_id,user_id) DO UPDATE SET start_time=excluded.start_time,end_time=excluded.end_time,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP");
   for(const h of hours??[])upsertHours.run(shiftId,h.userId,h.startTime,h.endTime,actorId);
   this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)").run(actorId,"REPORT_UPDATE","SHIFT",shiftId,JSON.stringify({count:entries.length}));
  })();
 }
 reportOwnQuantities(actorId:number,shiftId:number,entries:Array<{quantity:number;unit:Unit}>,hours?:{startTime:string;endTime:string},now=new Date()):void{
  const actor=this.actor(actorId);const shift=this.db.prepare("SELECT date,start_time,status FROM shifts WHERE id=?").get(shiftId) as {date:string;start_time:string;status:string}|undefined;
  if(!actor?.active||!shift)throw new Error("אין הרשאה");if(shift.status!=="PUBLISHED")throw new Error("מצב המשמרת אינו מאפשר דיווח");
  const assigned=this.db.prepare("SELECT 1 FROM shift_pickers WHERE shift_id=? AND user_id=?").get(shiftId,actorId);
  if(!assigned)throw new Error("אינך משובץ למשמרת זו");
  if(jerusalemInstant(shift.date,shift.start_time)>now)throw new Error("ניתן לדווח על תוצאות רק החל משעת תחילת המשמרת");
  const already=this.db.prepare("SELECT 1 FROM audit_events WHERE actor_id=? AND action='SELF_REPORT' AND entity_type='SHIFT' AND entity_id=?").get(actorId,shiftId);
  if(already)throw new Error("כבר דיווחת על משמרת זו");
  if(entries.length===0)throw new Error("יש להזין לפחות שורת דיווח אחת");
  const allowedUnits=this.reportUnits(shiftId);
  const units=new Set<Unit>();
  for(const entry of entries){
   if(allowedUnits.length>0&&!allowedUnits.includes(entry.unit))throw new Error("ניתן לדווח רק ביחידות המידה שהוגדרו ליעד אישי במשמרת זו");
   if(!Number.isFinite(entry.quantity)||entry.quantity<0||entry.quantity>1_000_000)throw new Error("כמות אינה תקינה");
   if(units.has(entry.unit))throw new Error("יחידת מידה כפולה");units.add(entry.unit);
  }
  this.db.transaction(()=>{
   this.db.prepare("DELETE FROM quantities WHERE shift_id=? AND user_id=?").run(shiftId,actorId);
   const insert=this.db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?)");for(const entry of entries)insert.run(shiftId,actorId,entry.quantity,entry.unit,actorId);
   if(hours)this.db.prepare("INSERT INTO shift_hours(shift_id,user_id,start_time,end_time,updated_by,updated_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(shift_id,user_id) DO UPDATE SET start_time=excluded.start_time,end_time=excluded.end_time,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP").run(shiftId,actorId,hours.startTime,hours.endTime,actorId);
   this.db.prepare("DELETE FROM shift_report_reminders WHERE shift_id=? AND user_id=?").run(shiftId,actorId);
   this.db.prepare("UPDATE shift_pickers SET self_reported_at=CURRENT_TIMESTAMP WHERE shift_id=? AND user_id=?").run(shiftId,actorId);
   this.db.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES(?,?,?,?,?)").run(actorId,"SELF_REPORT","SHIFT",shiftId,JSON.stringify({count:entries.length}));
  })();
 }
 ownGoal(actorId:number,shiftId:number):Array<{unit:Unit;goal:number}>{
  return this.db.prepare("SELECT unit,goal FROM worker_goals WHERE shift_id=? AND user_id=?").all(shiftId,actorId) as Array<{unit:Unit;goal:number}>;
 }
 setOwnGoal(actorId:number,shiftId:number,entries:Array<{unit:Unit;goal:number}>,now=new Date()):void{
  const actor=this.actor(actorId);const shift=this.db.prepare("SELECT date,start_time,status FROM shifts WHERE id=?").get(shiftId) as {date:string;start_time:string;status:string}|undefined;
  if(!actor?.active||!shift)throw new Error("אין הרשאה");if(shift.status!=="PUBLISHED")throw new Error("מצב המשמרת אינו מאפשר קביעת יעד");
  const assigned=this.db.prepare("SELECT 1 FROM shift_pickers WHERE shift_id=? AND user_id=?").get(shiftId,actorId);
  if(!assigned)throw new Error("אינך משובץ למשמרת זו");
  if(jerusalemInstant(shift.date,shift.start_time)<=now)throw new Error("ניתן לקבוע יעד אישי רק לפני תחילת המשמרת");
  if(entries.length===0)throw new Error("יש להזין לפחות שורת יעד אחת");
  const allowedUnits=(this.db.prepare("SELECT unit FROM shift_goal_units WHERE shift_id=?").all(shiftId) as Array<{unit:Unit}>).map(u=>u.unit);
  const units=new Set<Unit>();
  for(const entry of entries){
   if(!Number.isFinite(entry.goal)||entry.goal<=0||entry.goal>1_000_000)throw new Error("היעד אינו תקין");
   if(allowedUnits.length>0&&!allowedUnits.includes(entry.unit))throw new Error("יחידת מידה אינה זמינה ליעד אישי במשמרת זו");
   if(units.has(entry.unit))throw new Error("יחידת מידה כפולה");units.add(entry.unit);
  }
  this.db.transaction(()=>{
   this.db.prepare("DELETE FROM worker_goals WHERE shift_id=? AND user_id=?").run(shiftId,actorId);
   const insert=this.db.prepare("INSERT INTO worker_goals(shift_id,user_id,unit,goal) VALUES(?,?,?,?)");
   for(const entry of entries)insert.run(shiftId,actorId,entry.unit,entry.goal);
  })();
 }
 totals(actorId:number,shiftId:number):Array<{unit:Unit;produced:number;goal:number}>{
  const actor=this.actor(actorId);const shift=this.db.prepare("SELECT leader_id,status FROM shifts WHERE id=?").get(shiftId) as {leader_id:number|null;status:string}|undefined;if(!actor?.active||!shift||!["PUBLISHED","COMPLETED"].includes(shift.status)||(actor.role!=="ADMIN"&&shift.leader_id!==actorId))throw new Error("אין הרשאה");
  const produced=this.db.prepare("SELECT unit,SUM(quantity) produced FROM quantities WHERE shift_id=? GROUP BY unit").all(shiftId) as Array<{unit:Unit;produced:number}>;
  const goals=this.db.prepare("SELECT unit,goal FROM shift_goals WHERE shift_id=?").all(shiftId) as Array<{unit:Unit;goal:number}>;
  const map=new Map<Unit,{unit:Unit;produced:number;goal:number}>();
  for(const g of goals)map.set(g.unit,{unit:g.unit,produced:0,goal:g.goal});
  for(const p of produced){const existing=map.get(p.unit);if(existing)existing.produced=p.produced;else map.set(p.unit,{unit:p.unit,produced:p.produced,goal:0});}
  return [...map.values()];
 }
}
