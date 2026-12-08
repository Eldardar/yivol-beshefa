import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import fs from "node:fs";
import { createTestDb, migrate } from "@/lib/db";
import { AdminService } from "@/lib/services/admin";
import { getHousingReport } from "@/lib/housing-report";
import { SchedulingService } from "@/lib/services/scheduling";

let db: Database.Database;
beforeEach(() => { db = createTestDb(); });
afterEach(() => db.close());

function setup() {
  const admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
  const p1 = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("ראש", "leader@example.com", "0500000001", "PICKER", "x").lastInsertRowid);
  const p2 = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("קוטף", "picker@example.com", "0500000002", "PICKER", "x").lastInsertRowid);
  const farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק", "איש", "0500000003", "כתובת").lastInsertRowid);
  const field = Number(db.prepare("INSERT INTO plantation_fields(farm_id,fruit_type,fruit_subtype) VALUES(?,?,?)").run(farm, "תות", "סטרולסה").lastInsertRowid);
  const vehicle = Number(db.prepare("INSERT INTO vehicles(number,name) VALUES(?,?)").run("1", "טנדר").lastInsertRowid);
  for (const id of [p1,p2]) db.prepare("INSERT INTO availability(user_id,date,status) VALUES(?,?,?)").run(id,"2026-08-10","AVAILABLE");
  return { admin,p1,p2,farm,field,vehicle };
}

describe("זהות קוטף",()=>{
  it("שומר תעודת זהות ייחודית ומאפשר רשומות מורשת ללא תעודה",()=>{expect((db.prepare("PRAGMA table_info(users)").all() as Array<{name:string}>).some(column=>column.name==="national_id")).toBe(true);db.prepare("INSERT INTO users(name,email,phone,national_id,role,password_hash) VALUES(?,?,?,?,?,?)").run("א","id-a@example.com","0500000000","316250257","PICKER","x");expect(()=>db.prepare("INSERT INTO users(name,email,phone,national_id,role,password_hash) VALUES(?,?,?,?,?,?)").run("ב","id-b@example.com","0500000001","316250257","PICKER","x")).toThrow(/UNIQUE/);expect(()=>db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מורשת","legacy@example.com","0500000002","PICKER","x")).not.toThrow();});
  it("משדרג מסד גרסה 2 בלי לפגוע בקוטף קיים",()=>{const legacy=new Database(":memory:");try{legacy.exec("CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");for(const [version,file] of [[1,"migrations/001_initial.sql"],[2,"migrations/002_password_rotation.sql"]] as const){legacy.exec(fs.readFileSync(file,"utf8"));legacy.prepare("INSERT INTO schema_migrations(version) VALUES(?)").run(version);}legacy.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("קוטף ותיק","legacy-v2@example.com","0502223344","PICKER","x");migrate(legacy);expect(legacy.prepare("SELECT name,national_id FROM users WHERE email=?").get("legacy-v2@example.com")).toEqual({name:"קוטף ותיק",national_id:null});expect(legacy.prepare("SELECT 1 FROM schema_migrations WHERE version=3").get()).toEqual({1:1});}finally{legacy.close();}});
});

describe("ניהול וארכוב", () => {
  it("מנהל מעביר קוטף לארכיון, מבטל הפעלות ושומר אירוע ביקורת", () => {
    const x=setup(); db.prepare("INSERT INTO sessions(user_id,token_hash,expires_at,csrf_hash) VALUES(?,?,?,?)").run(x.p1,"t","2099-01-01","c");
    new AdminService(db).setActive(x.admin,"USER",x.p1,false);
    expect(db.prepare("SELECT active FROM users WHERE id=?").get(x.p1)).toEqual({active:0});
    expect(db.prepare("SELECT count(*) count FROM sessions WHERE user_id=?").get(x.p1)).toEqual({count:0});
    expect(db.prepare("SELECT action FROM audit_events WHERE entity_type='USER' AND entity_id=?").get(x.p1)).toEqual({action:"ARCHIVE"});
  });
  it("מונע ממנהל להעביר את עצמו לארכיון",()=>{const x=setup();expect(()=>new AdminService(db).setActive(x.admin,"USER",x.admin,false)).toThrow("עצמך");});
  it("מונע ארכוב משתמש או משאב המשובצים במשמרת תפעולית",()=>{const x=setup();const shift=Number(db.prepare("INSERT INTO shifts(date,start_time,end_time,plantation_field_id,leader_id,created_by) VALUES(?,?,?,?,?,?)").run("2026-08-10","06:00","12:00",x.field,x.p1,x.admin).lastInsertRowid);db.prepare("INSERT INTO shift_goals(shift_id,unit,goal) VALUES(?,?,?)").run(shift,"KG",1);db.prepare("INSERT INTO shift_pickers(shift_id,user_id) VALUES(?,?),(?,?)").run(shift,x.p1,shift,x.p2);db.prepare("INSERT INTO shift_vehicles(shift_id,vehicle_id) VALUES(?,?)").run(shift,x.vehicle);const service=new AdminService(db);for(const [entity,id] of [["USER",x.p1],["FARM",x.farm],["PLANTATION_FIELD",x.field],["VEHICLE",x.vehicle]] as const)expect(()=>service.setActive(x.admin,entity,id,false)).toThrow("משמרת פעילה");});
  it("שחזור משתמש מבטל הפעלות ודורש החלפת סיסמה",()=>{const x=setup();const service=new AdminService(db);service.setActive(x.admin,"USER",x.p1,false);db.prepare("INSERT INTO sessions(user_id,token_hash,expires_at,csrf_hash) VALUES(?,?,?,?)").run(x.p1,"late","2099-01-01","c");service.setActive(x.admin,"USER",x.p1,true);expect(db.prepare("SELECT active,must_change_password FROM users WHERE id=?").get(x.p1)).toEqual({active:1,must_change_password:1});expect(db.prepare("SELECT count(*) count FROM sessions WHERE user_id=?").get(x.p1)).toEqual({count:0});});
  it("ארכוב משאב אינו מוחק היסטוריה",()=>{const x=setup();new AdminService(db).setActive(x.admin,"FARM",x.farm,false);expect(db.prepare("SELECT active FROM farms WHERE id=?").get(x.farm)).toEqual({active:0});expect(db.prepare("SELECT count(*) count FROM plantation_fields WHERE farm_id=?").get(x.farm)).toEqual({count:1});});
});

describe("איפוס סיסמה לקוטף",()=>{
  it("מנהל מאפס סיסמה לקוטף פעיל, מבטל הפעלות וכופה החלפה",async()=>{
    const x=setup();
    db.prepare("INSERT INTO sessions(user_id,token_hash,expires_at,csrf_hash) VALUES(?,?,?,?)").run(x.p1,"t","2099-01-01","c");
    const before=(db.prepare("SELECT password_hash FROM users WHERE id=?").get(x.p1) as {password_hash:string}).password_hash;
    const password=await new AdminService(db).resetPickerPassword(x.admin,x.p1);
    expect(password.length).toBeGreaterThanOrEqual(8);
    const after=db.prepare("SELECT password_hash,must_change_password FROM users WHERE id=?").get(x.p1) as {password_hash:string;must_change_password:number};
    expect(after.password_hash).not.toBe(before);
    expect(after.must_change_password).toBe(1);
    expect(db.prepare("SELECT count(*) count FROM sessions WHERE user_id=?").get(x.p1)).toEqual({count:0});
    expect(db.prepare("SELECT action FROM audit_events WHERE entity_type='USER' AND entity_id=? AND action='PASSWORD_RESET'").get(x.p1)).toEqual({action:"PASSWORD_RESET"});
  });
  it("דוחה איפוס עבור מנהל שאינו קוטף",async()=>{const x=setup();await expect(new AdminService(db).resetPickerPassword(x.admin,x.admin)).rejects.toThrow("קוטף פעיל");});
  it("דוחה איפוס עבור קוטף בארכיון",async()=>{const x=setup();new AdminService(db).setActive(x.admin,"USER",x.p1,false);await expect(new AdminService(db).resetPickerPassword(x.admin,x.p1)).rejects.toThrow("קוטף פעיל");});
  it("דוחה מזהה מזויף ומשתמש שאינו מנהל",async()=>{const x=setup();await expect(new AdminService(db).resetPickerPassword(x.admin,-1)).rejects.toThrow("מזהה אינו תקין");await expect(new AdminService(db).resetPickerPassword(x.p1,x.p2)).rejects.toThrow("אין הרשאה");});
});

describe("עריכת משמרת",()=>{
  it("מעדכן טיוטה ומונע התנגשות מול משמרת אחרת",()=>{const x=setup();const service=new SchedulingService(db);const first=service.createShift(x.admin,{date:"2026-08-10",startTime:"06:00",endTime:"12:00",plantationFieldId:x.field,pickerIds:[x.p1],leaderId:x.p1,vehicleIds:[x.vehicle],goals:[{unit:"KG",goal:10}],notes:""}).shiftId;expect(()=>service.updateShift(x.admin,first,{date:"2026-08-10",startTime:"06:00",endTime:"12:00",plantationFieldId:x.field,pickerIds:[x.p1,x.p2],leaderId:x.p1,vehicleIds:[x.vehicle],goals:[{unit:"KG",goal:12}],notes:"עודכן"})).not.toThrow();expect(db.prepare("SELECT notes FROM shifts WHERE id=?").get(first)).toEqual({notes:"עודכן"});expect(db.prepare("SELECT unit,goal FROM shift_goals WHERE shift_id=?").all(first)).toEqual([{unit:"KG",goal:12}]);});
  it("עריכה חומרית של משמרת שפורסמה מודיעה לקוטפים המושפעים",()=>{const x=setup();for(const id of [x.p1,x.p2])db.prepare("INSERT INTO availability(user_id,date,status) VALUES(?,?,?)").run(id,"2099-08-10","AVAILABLE");const scheduling=new SchedulingService(db);const shift=scheduling.createShift(x.admin,{date:"2099-08-10",startTime:"06:00",endTime:"12:00",plantationFieldId:x.field,pickerIds:[x.p1],leaderId:x.p1,vehicleIds:[],goals:[{unit:"KG",goal:10}],notes:""}).shiftId;db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(shift);scheduling.updateShift(x.admin,shift,{date:"2099-08-10",startTime:"06:00",endTime:"12:00",plantationFieldId:x.field,pickerIds:[x.p2],leaderId:x.p2,vehicleIds:[],goals:[{unit:"KG",goal:20}],notes:"שינוי"});expect(db.prepare("SELECT count(*) count FROM notifications WHERE user_id IN (?,?)").get(x.p1,x.p2)).toEqual({count:2});});
  it("עריכת משמרת שפורסמה בעבר אינה מודיעה לקוטפים",()=>{const x=setup();const scheduling=new SchedulingService(db);const shift=scheduling.createShift(x.admin,{date:"2026-08-10",startTime:"06:00",endTime:"12:00",plantationFieldId:x.field,pickerIds:[x.p1],leaderId:x.p1,vehicleIds:[],goals:[{unit:"KG",goal:10}],notes:""}).shiftId;db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(shift);scheduling.updateShift(x.admin,shift,{date:"2026-08-10",startTime:"06:00",endTime:"12:00",plantationFieldId:x.field,pickerIds:[x.p2],leaderId:x.p2,vehicleIds:[],goals:[{unit:"KG",goal:20}],notes:"שינוי"});expect(db.prepare("SELECT count(*) count FROM notifications WHERE user_id IN (?,?)").get(x.p1,x.p2)).toEqual({count:0});});
});

describe("תעריפי יחידות לחלקה",()=>{
  it("מנהל שומר תעריפים, מחליף רשימה קודמת ורושם אירוע ביקורת",()=>{
    const x=setup(); const service=new AdminService(db);
    service.setFieldUnitRates(x.admin,x.field,{rates:[{unit:"KG",rateNis:2.5},{unit:"CRATE_SMALL",rateNis:15}]});
    expect(service.listFieldUnitRates(x.field)).toEqual([{unit:"CRATE_SMALL",rateNis:15,tiers:[]},{unit:"KG",rateNis:2.5,tiers:[]}]);
    expect(db.prepare("SELECT action FROM audit_events WHERE entity_type='FIELD_UNIT_RATES' AND entity_id=?").get(x.field)).toEqual({action:"UPDATE"});
    service.setFieldUnitRates(x.admin,x.field,{rates:[{unit:"BUCKET",rateNis:1000}]});
    expect(service.listFieldUnitRates(x.field)).toEqual([{unit:"BUCKET",rateNis:1000,tiers:[]}]);
  });
  it("דוחה יחידה כפולה, סכום לא חיובי, מזהה מזויף ומשתמש שאינו מנהל",()=>{
    const x=setup(); const service=new AdminService(db);
    expect(()=>service.setFieldUnitRates(x.admin,x.field,{rates:[{unit:"KG",rateNis:1},{unit:"KG",rateNis:2}]})).toThrow();
    expect(()=>service.setFieldUnitRates(x.admin,x.field,{rates:[{unit:"KG",rateNis:0}]})).toThrow();
    expect(()=>service.setFieldUnitRates(x.admin,-1,{rates:[]})).toThrow("מזהה אינו תקין");
    expect(()=>service.setFieldUnitRates(x.p1,x.field,{rates:[]})).toThrow("אין הרשאה");
  });
  it("שומר מדרגות תמחור לפי כמות ומחשב סכום מדורג ב־SQL",()=>{
    const x=setup(); const service=new AdminService(db);
    const tiers=[{aboveQuantity:10,rateNis:3,appliesToAll:false},{aboveQuantity:20,rateNis:4,appliesToAll:true}];
    service.setFieldUnitRates(x.admin,x.field,{rates:[{unit:"KG",rateNis:2,tiers}]});
    expect(service.listFieldUnitRates(x.field)).toEqual([{unit:"KG",rateNis:2,tiers}]);
    const amount=(q:number)=>(db.prepare("SELECT unit_amount(?,rate_nis,tiers) a FROM field_unit_rates WHERE field_id=?").get(q,x.field) as {a:number}).a;
    expect(amount(15)).toBe(35);
    expect(amount(25)).toBe(100);
    expect(()=>service.setFieldUnitRates(x.admin,x.field,{rates:[{unit:"KG",rateNis:2,tiers:[{aboveQuantity:20,rateNis:3},{aboveQuantity:10,rateNis:4}]}]})).toThrow();
  });
  it("דוחה חלקה שלא קיימת",()=>{const x=setup();const service=new AdminService(db);expect(()=>service.setFieldUnitRates(x.admin,999,{rates:[]})).toThrow("החלקה לא נמצאה");expect(()=>service.listFieldUnitRates(999)).toThrow("החלקה לא נמצאה");});
});

describe("הודעה מותאמת אישית ותזמון",()=>{
  it("שולח הודעה מיידית לנמענים שנבחרו בלבד",async()=>{
    const x=setup();
    const result=await new AdminService(db).sendOrScheduleNotification(x.admin,{title:"כותרת",body:"תוכן",userIds:[x.p1],sendAt:""});
    expect(result).toEqual({sent:1});
    expect(db.prepare("SELECT user_id,title,body FROM notifications").all()).toEqual([{user_id:x.p1,title:"כותרת",body:"תוכן"}]);
  });
  it("מתעלם מנמענים לא פעילים ודוחה כשלא נותר אף אחד",async()=>{
    const x=setup();
    new AdminService(db).setActive(x.admin,"USER",x.p2,false);
    const result=await new AdminService(db).sendOrScheduleNotification(x.admin,{title:"כותרת",body:"תוכן",userIds:[x.p1,x.p2],sendAt:""});
    expect(result).toEqual({sent:1});
    await expect(new AdminService(db).sendOrScheduleNotification(x.admin,{title:"כותרת",body:"תוכן",userIds:[x.p2],sendAt:""})).rejects.toThrow("נמענים פעילים");
  });
  it("מתזמן הודעה עתידית ושומר נמענים, ודוחה מועד בעבר",async()=>{
    const x=setup();
    const result=await new AdminService(db).sendOrScheduleNotification(x.admin,{title:"כותרת",body:"תוכן",userIds:[x.p1,x.p2],sendAt:"2099-01-01T10:00"});
    expect(result).toEqual({scheduled:true});
    expect(db.prepare("SELECT count(*) count FROM notifications").get()).toEqual({count:0});
    const scheduled=new AdminService(db).listScheduledNotifications();
    expect(scheduled).toEqual([{id:scheduled[0]!.id,title:"כותרת",body:"תוכן",sendAt:"2099-01-01T10:00",recipientCount:2}]);
    await expect(new AdminService(db).sendOrScheduleNotification(x.admin,{title:"כותרת",body:"תוכן",userIds:[x.p1],sendAt:"2020-01-01T10:00"})).rejects.toThrow("בעתיד");
  });
  it("מבטל הודעה מתוזמנת ורושם אירוע ביקורת, ומונע ביטול כפול",async()=>{
    const x=setup();
    await new AdminService(db).sendOrScheduleNotification(x.admin,{title:"כותרת",body:"תוכן",userIds:[x.p1],sendAt:"2099-01-01T10:00"});
    const [scheduled]=new AdminService(db).listScheduledNotifications();
    new AdminService(db).cancelScheduledNotification(x.admin,scheduled!.id);
    expect(new AdminService(db).listScheduledNotifications()).toEqual([]);
    expect(db.prepare("SELECT action FROM audit_events WHERE entity_type='SCHEDULED_NOTIFICATION' AND entity_id=?").get(scheduled!.id)).toEqual({action:"CANCEL"});
    expect(()=>new AdminService(db).cancelScheduledNotification(x.admin,scheduled!.id)).toThrow("לא נמצאה");
  });
  it("דוחה משתמש שאינו מנהל",async()=>{
    const x=setup();
    await expect(new AdminService(db).sendOrScheduleNotification(x.p1,{title:"כותרת",body:"תוכן",userIds:[x.p2],sendAt:""})).rejects.toThrow("אין הרשאה");
  });
});

describe("עריכת מגורים על ידי מנהל", () => {
  it("מעדכן ימים, שולח התראה ורושם ביקורת", async () => {
    const x = setup();
    db.prepare("INSERT INTO housing_status(user_id,date,status) VALUES(?,?,?)").run(x.p1, "2026-08-11", "AWAY");
    await new AdminService(db).setWorkerHousing(x.admin, { userId: x.p1, entries: [{ date: "2026-08-10", status: "IN_VILLAGE" }, { date: "2026-08-11", status: null }] });
    expect(db.prepare("SELECT date,status FROM housing_status WHERE user_id=? ORDER BY date").all(x.p1)).toEqual([{ date: "2026-08-10", status: "IN_VILLAGE" }]);
    expect(db.prepare("SELECT title FROM notifications WHERE user_id=?").get(x.p1)).toEqual({ title: "עדכון סידור שינה" });
    expect(db.prepare("SELECT entity_type FROM audit_events WHERE actor_id=? AND entity_type='HOUSING'").get(x.admin)).toEqual({ entity_type: "HOUSING" });
  });
  it("מאפשר למנהל לעדכן גם תאריכי עבר", async () => {
    const x = setup();
    await new AdminService(db).setWorkerHousing(x.admin, { userId: x.p1, entries: [{ date: "2026-08-01", status: "AWAY" }] });
    expect(db.prepare("SELECT date,status FROM housing_status WHERE user_id=?").all(x.p1)).toEqual([{ date: "2026-08-01", status: "AWAY" }]);
  });
  it("משבץ עובד לאפשרות לינה בכפר ושומר שיבוץ קיים כשלא נשלחה אפשרות", async () => {
    const x = setup();
    const village = Number(db.prepare("INSERT INTO villages(name,description,location) VALUES(?,?,?)").run("כפר", "", "").lastInsertRowid);
    const option = Number(db.prepare("INSERT INTO village_sleeping_options(village_id,name,description,cost_per_day) VALUES(?,?,?,?)").run(village, "אוהל", "", 40).lastInsertRowid);
    db.prepare("INSERT INTO village_available_months(village_id,month) VALUES(?,?)").run(village, 8);
    const service = new AdminService(db);
    await service.setWorkerHousing(x.admin, { userId: x.p1, entries: [{ date: "2026-08-10", status: "IN_VILLAGE", sleepingOptionId: option }, { date: "2026-08-11", status: "MAYBE", sleepingOptionId: option }] });
    await service.setWorkerHousing(x.admin, { userId: x.p1, entries: [{ date: "2026-08-10", status: "MAYBE" }, { date: "2026-08-11", status: "AWAY", sleepingOptionId: option }] });
    expect(db.prepare("SELECT date,status,sleeping_option_id FROM housing_status WHERE user_id=? ORDER BY date").all(x.p1)).toEqual([
      { date: "2026-08-10", status: "MAYBE", sleeping_option_id: option },
      { date: "2026-08-11", status: "AWAY", sleeping_option_id: null }
    ]);
    await expect(service.setWorkerHousing(x.admin, { userId: x.p1, entries: [{ date: "2026-09-01", status: "IN_VILLAGE", sleepingOptionId: option }] })).rejects.toThrow(/אינה זמינה/);
  });
  it("חוסם משתמש שאינו מנהל ויעד שאינו קוטף", async () => {
    const x = setup();
    const service = new AdminService(db);
    await expect(service.setWorkerHousing(x.p2, { userId: x.p1, entries: [{ date: "2026-08-12", status: "AWAY" }] })).rejects.toThrow(/אין הרשאה/);
    await expect(service.setWorkerHousing(x.admin, { userId: x.admin, entries: [{ date: "2026-08-12", status: "AWAY" }] })).rejects.toThrow(/עובד לא נמצא/);
    expect(db.prepare("SELECT COUNT(*) AS n FROM housing_status").get()).toEqual({ n: 0 });
  });
});

describe("שינוי מחיר לילה בודד על ידי מנהל", () => {
  const book = () => {
    const x = setup();
    const village = Number(db.prepare("INSERT INTO villages(name,description,location) VALUES(?,?,?)").run("כפר", "", "").lastInsertRowid);
    const option = Number(db.prepare("INSERT INTO village_sleeping_options(village_id,name,description,cost_per_day) VALUES(?,?,?,?)").run(village, "אוהל", "", 40).lastInsertRowid);
    const other = Number(db.prepare("INSERT INTO village_sleeping_options(village_id,name,description,cost_per_day) VALUES(?,?,?,?)").run(village, "קרוואן", "", 80).lastInsertRowid);
    db.prepare("INSERT INTO village_available_months(village_id,month) VALUES(?,?)").run(village, 8);
    db.prepare("INSERT INTO housing_status(user_id,date,status,sleeping_option_id) VALUES(?,?,?,?)").run(x.p1, "2026-08-10", "IN_VILLAGE", option);
    return { ...x, option, other };
  };
  const override = (userId: number) => (db.prepare("SELECT price_override FROM housing_status WHERE user_id=? AND date='2026-08-10'").get(userId) as { price_override: number | null } | undefined)?.price_override;

  it("שומר מחיר מותאם, מעדכן את דוח המגורים ושולח התראה לעובד/ת", async () => {
    const x = book();
    expect(await new AdminService(db).setHousingNightPrice(x.admin, { userId: x.p1, date: "2026-08-10", price: 15 })).toBe(true);
    expect(override(x.p1)).toBe(15);
    expect(getHousingReport(db, {}).find(r => r.user_id === x.p1)).toMatchObject({ nights: 1, cost: 15 });
    const note = db.prepare("SELECT title,body FROM notifications WHERE user_id=?").get(x.p1) as { title: string; body: string };
    expect(note.title).toBe("עדכון מחיר לילה");
    expect(note.body).toContain("₪40");
    expect(note.body).toContain("₪15");
    expect(db.prepare("SELECT entity_type FROM audit_events WHERE actor_id=? AND entity_type='HOUSING_PRICE'").get(x.admin)).toBeTruthy();
  });
  it("לא שולח התראה כשהמחיר לא השתנה, ומחיר רגיל נשמר כ-NULL", async () => {
    const x = book();
    const service = new AdminService(db);
    expect(await service.setHousingNightPrice(x.admin, { userId: x.p1, date: "2026-08-10", price: 40 })).toBe(false);
    await service.setHousingNightPrice(x.admin, { userId: x.p1, date: "2026-08-10", price: 15 });
    expect(await service.setHousingNightPrice(x.admin, { userId: x.p1, date: "2026-08-10", price: null })).toBe(true);
    expect(override(x.p1)).toBeNull();
    expect(db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id=?").get(x.p1)).toEqual({ n: 2 });
  });
  it("מאפס את המחיר המותאם כשאפשרות הלינה משתנה, ושומר אותו כשרק הסטטוס משתנה", async () => {
    const x = book();
    const service = new AdminService(db);
    await service.setHousingNightPrice(x.admin, { userId: x.p1, date: "2026-08-10", price: 15 });
    await service.setWorkerHousing(x.admin, { userId: x.p1, entries: [{ date: "2026-08-10", status: "MAYBE", sleepingOptionId: x.option }] });
    expect(override(x.p1)).toBe(15);
    await service.setWorkerHousing(x.admin, { userId: x.p1, entries: [{ date: "2026-08-10", status: "IN_VILLAGE", sleepingOptionId: x.other }] });
    expect(override(x.p1)).toBeNull();
  });
  it("דוחה לילה שאינו בכפר, מחיר שלילי ומשתמש שאינו מנהל", async () => {
    const x = book();
    const service = new AdminService(db);
    await expect(service.setHousingNightPrice(x.admin, { userId: x.p1, date: "2026-08-11", price: 10 })).rejects.toThrow(/לא נמצא לילה/);
    await expect(service.setHousingNightPrice(x.admin, { userId: x.p1, date: "2026-08-10", price: -1 })).rejects.toThrow();
    await expect(service.setHousingNightPrice(x.p2, { userId: x.p1, date: "2026-08-10", price: 10 })).rejects.toThrow(/אין הרשאה/);
    expect(override(x.p1)).toBeNull();
  });
});

describe("יעד חודשי של מנהל", () => {
  it("שומר יעד בכמה יחידות לטווח תאריכים, מחליף אותו ומנקה",()=>{const x=setup();const service=new AdminService(db);expect(service.goal(x.admin)).toBeNull();service.setGoal(x.admin,{startDate:"2026-09-10",endDate:"2026-10-20",goals:[{unit:"DOLAV",goal:"70"},{unit:"KG",goal:500}]});expect(service.goal(x.admin)).toEqual({name:"",showToWorkers:false,startDate:"2026-09-10",endDate:"2026-10-20",goals:expect.arrayContaining([{unit:"DOLAV",goal:70},{unit:"KG",goal:500}])});service.setGoal(x.admin,{startDate:"2026-11-01",endDate:"2026-11-01",goals:[{unit:"BAG",goal:3}]});expect(service.goal(x.admin)).toEqual({name:"",showToWorkers:false,startDate:"2026-11-01",endDate:"2026-11-01",goals:[{unit:"BAG",goal:3}]});service.clearGoal(x.admin);expect(service.goal(x.admin)).toBeNull();});
  it("דוחה יחידה כפולה, יעד שאינו חיובי, יעד ריק או תאריך סיום לפני ההתחלה",()=>{const x=setup();const service=new AdminService(db);const dates={startDate:"2026-09-01",endDate:"2026-09-30"};expect(()=>service.setGoal(x.admin,{...dates,goals:[{unit:"KG",goal:1},{unit:"KG",goal:2}]})).toThrow();expect(()=>service.setGoal(x.admin,{...dates,goals:[{unit:"KG",goal:0}]})).toThrow();expect(()=>service.setGoal(x.admin,{...dates,goals:[]})).toThrow();expect(()=>service.setGoal(x.admin,{startDate:"2026-09-30",endDate:"2026-09-01",goals:[{unit:"KG",goal:1}]})).toThrow();expect(()=>service.setGoal(x.admin,{startDate:"2026-02-30",endDate:"2026-03-01",goals:[{unit:"KG",goal:1}]})).toThrow();});
  it("שומר שם ליעד ומציג לעובדים רק יעדים שסומנו להצגה ושטרם הסתיימו",()=>{const x=setup();const service=new AdminService(db);service.setGoal(x.admin,{name:"  קטיף נובמבר ",showToWorkers:true,startDate:"2026-11-01",endDate:"2026-11-30",goals:[{unit:"KG",goal:100}]});expect(service.goal(x.admin)).toMatchObject({name:"קטיף נובמבר",showToWorkers:true});expect(service.workerVisibleGoals("2026-11-15")).toEqual([{name:"קטיף נובמבר",showToWorkers:true,startDate:"2026-11-01",endDate:"2026-11-30",goals:[{unit:"KG",goal:100}]}]);expect(service.workerVisibleGoals("2026-12-01")).toEqual([]);service.setGoal(x.admin,{name:"פרטי",showToWorkers:false,startDate:"2026-11-01",endDate:"2026-11-30",goals:[{unit:"KG",goal:100}]});expect(service.workerVisibleGoals("2026-11-15")).toEqual([]);expect(()=>service.setGoal(x.admin,{name:"א".repeat(81),startDate:"2026-11-01",endDate:"2026-11-30",goals:[{unit:"KG",goal:1}]})).toThrow();});
  it("מנהל שומר, מחליף ומנקה יעד אישי לעובד",()=>{const x=setup();const service=new AdminService(db);expect(service.employeeGoal(x.p1)).toBeNull();service.setEmployeeGoal(x.admin,{userId:x.p1,name:" יעד דצמבר ",startDate:"2026-12-01",endDate:"2026-12-31",goals:[{unit:"KG",goal:"300"},{unit:"BAG",goal:4}]});expect(service.employeeGoal(x.p1)).toEqual({name:"יעד דצמבר",startDate:"2026-12-01",endDate:"2026-12-31",goals:expect.arrayContaining([{unit:"KG",goal:300},{unit:"BAG",goal:4}])});expect(Object.keys(service.employeeGoals())).toEqual([String(x.p1)]);service.setEmployeeGoal(x.admin,{userId:x.p1,startDate:"2027-01-01",endDate:"2027-01-10",goals:[{unit:"DOLAV",goal:2}]});expect(service.employeeGoal(x.p1)).toEqual({name:"",startDate:"2027-01-01",endDate:"2027-01-10",goals:[{unit:"DOLAV",goal:2}]});service.clearEmployeeGoal(x.admin,x.p1);expect(service.employeeGoal(x.p1)).toBeNull();expect(()=>service.setEmployeeGoal(x.admin,{userId:x.admin,startDate:"2026-12-01",endDate:"2026-12-31",goals:[{unit:"KG",goal:1}]})).toThrow("העובד לא נמצא");expect(()=>service.setEmployeeGoal(x.admin,{userId:x.p1,startDate:"2026-12-31",endDate:"2026-12-01",goals:[{unit:"KG",goal:1}]})).toThrow();});
  it("מונע מקוטף לקבוע או לנקות יעד אישי",()=>{const x=setup();const service=new AdminService(db);expect(()=>service.setEmployeeGoal(x.p1,{userId:x.p1,startDate:"2026-12-01",endDate:"2026-12-31",goals:[{unit:"KG",goal:1}]})).toThrow("אין הרשאה");expect(()=>service.clearEmployeeGoal(x.p1,x.p1)).toThrow("אין הרשאה");});
  it("מונע מקוטף לשמור או לנקות יעד מנהל",()=>{const x=setup();const service=new AdminService(db);expect(()=>service.setGoal(x.p1,{startDate:"2026-09-01",endDate:"2026-09-30",goals:[{unit:"KG",goal:1}]})).toThrow("אין הרשאה");expect(()=>service.clearGoal(x.p1)).toThrow("אין הרשאה");});
});
