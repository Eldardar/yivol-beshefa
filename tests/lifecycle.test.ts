import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type Database from "better-sqlite3";
import { createTestDb } from "@/lib/db";
import { ShiftService } from "@/lib/services/shifts";

let db: Database.Database;
beforeEach(() => { db = createTestDb(); });
afterEach(() => db.close());

function setup() {
  const admin = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("מנהל", "admin@example.com", "0500000000", "ADMIN", "x").lastInsertRowid);
  const p1 = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("ראש", "leader@example.com", "0500000001", "PICKER", "x").lastInsertRowid);
  const p2 = Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("קוטף", "picker@example.com", "0500000002", "PICKER", "x").lastInsertRowid);
  const farm = Number(db.prepare("INSERT INTO farms(name,contact_person,phone,address) VALUES(?,?,?,?)").run("משק", "איש", "0500000003", "כתובת").lastInsertRowid);
  const field = Number(db.prepare("INSERT INTO plantation_fields(farm_id,fruit_type,fruit_subtype) VALUES(?,?,?)").run(farm, "תות", "סטרולסה").lastInsertRowid);
  const shift = Number(db.prepare("INSERT INTO shifts(date,start_time,end_time,plantation_field_id,leader_id,notes,created_by) VALUES(?,?,?,?,?,?,?)").run("2026-08-10", "06:00", "12:00", field, p1, "", admin).lastInsertRowid);
  db.prepare("INSERT INTO shift_goals(shift_id,unit,goal) VALUES(?,?,?)").run(shift, "KG", 10.5);
  db.prepare("INSERT INTO shift_pickers(shift_id,user_id) VALUES(?,?),(?,?)").run(shift, p1, shift, p2);
  db.prepare("INSERT INTO availability(user_id,date,status) VALUES(?,?,?),(?,?,?)").run(p1,"2026-08-10","AVAILABLE",p2,"2026-08-10","AVAILABLE");
  return { admin, p1, p2, shift, field };
}

describe("מחזור משמרת ודיווח", () => {
  it("מוביל אינו רואה או מעדכן דוח של טיוטה",()=>{const x=setup();expect(()=>new ShiftService(db).saveQuantities(x.p1,x.shift,[{userId:x.p1,quantity:1,unit:"KG"}])).toThrow("מצב המשמרת");});
  it("רק מנהל מפרסם ויוצר התראה לכל קוטף", () => {
    const x = setup(); const service = new ShiftService(db);
    expect(() => service.transition(x.p1, x.shift, "PUBLISHED")).toThrow("אין הרשאה");
    service.transition(x.admin, x.shift, "PUBLISHED");
    expect(db.prepare("SELECT count(*) count FROM notifications").get()).toEqual({ count: 2 });
  });

  it("רק ראש הצוות או מנהל מדווחים והסכום מחושב", () => {
    const x = setup(); const service = new ShiftService(db); db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    expect(() => service.saveQuantities(x.p2, x.shift, [{ userId: x.p1, quantity: 1, unit: "KG" }])).toThrow("אין הרשאה");
    service.saveQuantities(x.p1, x.shift, [{ userId: x.p1, quantity: 4.25, unit: "KG" }, { userId: x.p2, quantity: 5.5, unit: "KG" }]);
    expect(service.totals(x.admin, x.shift)).toEqual([{ unit: "KG", produced: 9.75, goal: 10.5 }]);
  });

  it("מאפשר לקוטף לדווח מספר יחידות מידה באותה משמרת", () => {
    const x = setup(); const service = new ShiftService(db); db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    db.prepare("INSERT INTO shift_goals(shift_id,unit,goal) VALUES(?,?,?)").run(x.shift, "CRATE_LARGE", 5);
    service.saveQuantities(x.p1, x.shift, [{ userId: x.p1, quantity: 3, unit: "KG" }, { userId: x.p1, quantity: 2, unit: "CRATE_LARGE" }, { userId: x.p2, quantity: 1, unit: "KG" }]);
    expect(service.totals(x.admin, x.shift).sort((a,b)=>a.unit.localeCompare(b.unit))).toEqual([
      { unit: "CRATE_LARGE", produced: 2, goal: 5 }, { unit: "KG", produced: 4, goal: 10.5 }
    ]);
    expect(() => service.saveQuantities(x.p1, x.shift, [{ userId: x.p1, quantity: 1, unit: "KG" }, { userId: x.p1, quantity: 2, unit: "KG" }, { userId: x.p2, quantity: 1, unit: "KG" }])).toThrow("יחידת מידה כפולה");
  });

  it("מגביל את הדיווח ליחידות המידה של היעד האישי", () => {
    const x = setup(); const service = new ShiftService(db); db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    db.prepare("INSERT INTO shift_goal_units(shift_id,unit) VALUES(?,?)").run(x.shift, "CRATE_SMALL");
    expect(() => service.saveQuantities(x.p1, x.shift, [{ userId: x.p1, quantity: 2, unit: "KG" }, { userId: x.p2, quantity: 1, unit: "CRATE_SMALL" }])).toThrow("יחידות המידה שהוגדרו ליעד אישי");
    expect(() => service.reportOwnQuantities(x.p2, x.shift, [{ quantity: 2, unit: "BUCKET" }], undefined, new Date("2026-08-10T12:00:00Z"))).toThrow("יחידות המידה שהוגדרו ליעד אישי");
    service.reportOwnQuantities(x.p2, x.shift, [{ quantity: 3, unit: "CRATE_SMALL" }], undefined, new Date("2026-08-10T12:00:00Z"));
    expect(db.prepare("SELECT quantity,unit FROM quantities WHERE shift_id=? AND user_id=?").all(x.shift, x.p2)).toEqual([{ quantity: 3, unit: "CRATE_SMALL" }]);
  });

  it("מאפשר יעד ודיווח בשעות שכר", () => {
    const x = setup(); const service = new ShiftService(db); db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    db.prepare("DELETE FROM shift_goals WHERE shift_id=?").run(x.shift);
    db.prepare("INSERT INTO shift_goals(shift_id,unit,goal) VALUES(?,?,?)").run(x.shift, "HOURS", 12);
    service.saveQuantities(x.p1, x.shift, [{ userId: x.p1, quantity: 6, unit: "HOURS" }, { userId: x.p2, quantity: 5.5, unit: "HOURS" }]);
    expect(service.totals(x.admin, x.shift)).toEqual([{ unit: "HOURS", produced: 11.5, goal: 12 }]);
  });

  it("שומר דוח חלקי, גם בלי כמויות כלל", () => {
    const x = setup(); const service = new ShiftService(db); db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    service.saveQuantities(x.p1, x.shift, [{ userId: x.p1, quantity: 1, unit: "KG" }]);
    expect(db.prepare("SELECT user_id,quantity FROM quantities WHERE shift_id=?").all(x.shift)).toEqual([{ user_id: x.p1, quantity: 1 }]);
    service.saveQuantities(x.p1, x.shift, [], { teamLeaderDetails: "בינתיים" });
    expect(db.prepare("SELECT count(*) count FROM quantities WHERE shift_id=?").get(x.shift)).toEqual({ count: 0 });
  });

  it("דוחה כמות עבור מי שאינו משובץ וכמות שלילית", () => {
    const x = setup(); const service = new ShiftService(db); db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    expect(() => service.saveQuantities(x.p1, x.shift, [{ userId: 999, quantity: 2, unit: "KG" }, { userId: x.p2, quantity: 1, unit: "KG" }])).toThrow("אינו משובץ");
    expect(() => service.saveQuantities(x.p1, x.shift, [{ userId: x.p1, quantity: -1, unit: "KG" }, { userId: x.p2, quantity: 1, unit: "KG" }])).toThrow("כמות");
  });
  it("פרסום ופתיחה מחדש מאמתים מחדש משאבים והתנגשויות",()=>{const x=setup();const service=new ShiftService(db);db.prepare("UPDATE users SET active=0 WHERE id=?").run(x.p2);// A picker deactivated after being assigned stays on the shift and doesn't block publishing.
expect(()=>service.transition(x.admin,x.shift,"PUBLISHED")).not.toThrow();db.prepare("UPDATE users SET active=1 WHERE id=?").run(x.p2);db.prepare("UPDATE shifts SET status='CANCELLED' WHERE id=?").run(x.shift);const other=Number(db.prepare("INSERT INTO shifts(date,start_time,end_time,plantation_field_id,leader_id,created_by) VALUES(?,?,?,?,?,?)").run("2026-08-10","06:00","12:00",x.field,x.p1,x.admin).lastInsertRowid);db.prepare("INSERT INTO shift_goals(shift_id,unit,goal) VALUES(?,?,?)").run(other,"KG",1);db.prepare("INSERT INTO shift_pickers(shift_id,user_id) VALUES(?,?)").run(other,x.p1);expect(()=>service.transition(x.admin,x.shift,"DRAFT")).toThrow("שיבוץ כפול");});
  it("אינו משלים משמרת בלי דוח מלא ומדויק לכל הקוטפים",()=>{const x=setup();const service=new ShiftService(db);service.transition(x.admin,x.shift,"PUBLISHED");expect(()=>service.transition(x.admin,x.shift,"COMPLETED")).toThrow("דיווח מלא");db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?)").run(x.shift,x.p1,1,"KG",x.admin);expect(()=>service.transition(x.admin,x.shift,"COMPLETED")).toThrow("דיווח מלא");db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?)").run(x.shift,x.p2,2,"KG",x.admin);expect(()=>service.transition(x.admin,x.shift,"COMPLETED")).toThrow("תוצאה סופית");expect(()=>service.transition(x.admin,x.shift,"COMPLETED",{results:[{unit:"KG",result:9.75}]})).not.toThrow();expect(db.prepare("SELECT actual FROM shift_goals WHERE shift_id=? AND unit='KG'").get(x.shift)).toEqual({actual:9.75});});
  it("אינו משלים משמרת כשקוטף מדווח מספר יחידות וקוטף אחר לא דיווח כלל",()=>{const x=setup();const service=new ShiftService(db);service.transition(x.admin,x.shift,"PUBLISHED");db.prepare("INSERT INTO quantities(shift_id,user_id,quantity,unit,updated_by) VALUES(?,?,?,?,?),(?,?,?,?,?)").run(x.shift,x.p1,3,"KG",x.admin,x.shift,x.p1,2,"CRATE_LARGE",x.admin);expect(()=>service.transition(x.admin,x.shift,"COMPLETED")).toThrow("דיווח מלא");});
  it("השלמה סופית ומשיכת פרסום מודיעה לצוות",()=>{const x=setup();const service=new ShiftService(db);service.transition(x.admin,x.shift,"PUBLISHED");db.prepare("DELETE FROM notifications").run();service.transition(x.admin,x.shift,"DRAFT");expect(db.prepare("SELECT count(*) count FROM notifications").get()).toEqual({count:2});service.transition(x.admin,x.shift,"PUBLISHED");service.saveQuantities(x.admin,x.shift,[{userId:x.p1,quantity:1,unit:"KG"},{userId:x.p2,quantity:2,unit:"KG"}]);service.transition(x.admin,x.shift,"COMPLETED",{results:[{unit:"KG",result:3}]});expect(()=>service.transition(x.admin,x.shift,"PUBLISHED")).toThrow("מעבר מצב");});
  it("גם מנהל אינו מדווח בטיוטה או בביטול",()=>{const x=setup();const service=new ShiftService(db);expect(()=>service.saveQuantities(x.admin,x.shift,[{userId:x.p1,quantity:1,unit:"KG"},{userId:x.p2,quantity:2,unit:"KG"}])).toThrow("מצב");db.prepare("UPDATE shifts SET status='CANCELLED' WHERE id=?").run(x.shift);expect(()=>service.saveQuantities(x.admin,x.shift,[{userId:x.p1,quantity:1,unit:"KG"},{userId:x.p2,quantity:2,unit:"KG"}])).toThrow("מצב");});
  it("מוביל המשמרת שומר שעות ופרטים יחד עם הדיווח",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    service.saveQuantities(x.p1,x.shift,[{userId:x.p1,quantity:1,unit:"KG"},{userId:x.p2,quantity:2,unit:"KG"}],{teamLeaderDetails:"הכל תקין"},[{userId:x.p1,startTime:"06:00",endTime:"10:30"}]);
    expect(db.prepare("SELECT team_leader_details FROM shifts WHERE id=?").get(x.shift)).toEqual({team_leader_details:"הכל תקין"});
    expect(db.prepare("SELECT start_time,end_time FROM shift_hours WHERE shift_id=? AND user_id=?").get(x.shift,x.p1)).toEqual({start_time:"06:00",end_time:"10:30"});
  });
  it("מוביל המשמרת יכול לעדכן שעות של קוטף שכבר דווחו",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    service.saveQuantities(x.p1,x.shift,[{userId:x.p1,quantity:1,unit:"KG"},{userId:x.p2,quantity:2,unit:"KG"}],undefined,[{userId:x.p2,startTime:"06:15",endTime:"10:45"}]);
    expect(db.prepare("SELECT start_time,end_time,updated_by FROM shift_hours WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({start_time:"06:15",end_time:"10:45",updated_by:x.p1});
    service.saveQuantities(x.p1,x.shift,[{userId:x.p1,quantity:1,unit:"KG"},{userId:x.p2,quantity:2,unit:"KG"}],undefined,[{userId:x.p2,startTime:"06:00",endTime:"11:00"}]);
    expect(db.prepare("SELECT start_time,end_time,updated_by FROM shift_hours WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({start_time:"06:00",end_time:"11:00",updated_by:x.p1});
  });
});

describe("דיווח תוצאות עצמי של קוטף", () => {
  it("חוסם דיווח עצמי במשמרת שאינה פורסמה",()=>{const x=setup();expect(()=>new ShiftService(db).reportOwnQuantities(x.p2,x.shift,[{quantity:1,unit:"KG"}])).toThrow("מצב המשמרת");});
  it("חוסם דיווח עצמי לקוטף שאינו משובץ למשמרת",()=>{
    const x=setup();db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    const outsider=Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("זר","outsider@example.com","0500000004","PICKER","x").lastInsertRowid);
    expect(()=>new ShiftService(db).reportOwnQuantities(outsider,x.shift,[{quantity:1,unit:"KG"}])).toThrow("אינך משובץ");
  });
  it("מאפשר לקוטף לדווח על התוצאות שלו בלבד, פעם אחת",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    service.reportOwnQuantities(x.p2,x.shift,[{quantity:4.5,unit:"KG"}]);
    expect(db.prepare("SELECT quantity,unit,updated_by FROM quantities WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({quantity:4.5,unit:"KG",updated_by:x.p2});
    expect(db.prepare("SELECT count(*) count FROM quantities WHERE shift_id=?").get(x.shift)).toEqual({count:1});
    expect(()=>service.reportOwnQuantities(x.p2,x.shift,[{quantity:6,unit:"KG"},{quantity:1,unit:"CRATE_LARGE"}])).toThrow("כבר דיווחת");
    expect(db.prepare("SELECT quantity FROM quantities WHERE shift_id=? AND user_id=?").all(x.shift,x.p2)).toEqual([{quantity:4.5}]);
  });
  it("שומר את מועד שליחת הדיווח העצמי של הקוטף",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    expect(db.prepare("SELECT self_reported_at FROM shift_pickers WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({self_reported_at:null});
    service.reportOwnQuantities(x.p2,x.shift,[{quantity:1,unit:"KG"}]);
    const row=db.prepare("SELECT self_reported_at FROM shift_pickers WHERE shift_id=? AND user_id=?").get(x.shift,x.p2) as {self_reported_at:string|null};
    expect(row.self_reported_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });
  it("חוסם כמות שלילית או יחידת מידה כפולה בדיווח עצמי",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    expect(()=>service.reportOwnQuantities(x.p2,x.shift,[{quantity:-1,unit:"KG"}])).toThrow("כמות");
    expect(()=>service.reportOwnQuantities(x.p2,x.shift,[{quantity:1,unit:"KG"},{quantity:2,unit:"KG"}])).toThrow("יחידת מידה כפולה");
  });
  it("מאפשר לקוטף לדווח את שעות המשמרת בפועל שלו בעצמו, פעם אחת",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    service.reportOwnQuantities(x.p2,x.shift,[{quantity:1,unit:"KG"}],{startTime:"06:15",endTime:"10:45"});
    expect(db.prepare("SELECT start_time,end_time,updated_by FROM shift_hours WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({start_time:"06:15",end_time:"10:45",updated_by:x.p2});
    expect(()=>service.reportOwnQuantities(x.p2,x.shift,[{quantity:2,unit:"KG"}],{startTime:"06:00",endTime:"11:00"})).toThrow("כבר דיווחת");
    expect(db.prepare("SELECT start_time,end_time FROM shift_hours WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({start_time:"06:15",end_time:"10:45"});
    expect(db.prepare("SELECT count(*) count FROM shift_hours WHERE shift_id=?").get(x.shift)).toEqual({count:1});
  });
  it("חוסם קביעת יעד אישי במשמרת שאינה פורסמה",()=>{const x=setup();expect(()=>new ShiftService(db).setOwnGoal(x.p2,x.shift,[{unit:"KG",goal:5}],new Date("2026-08-01T00:00:00Z"))).toThrow("מצב המשמרת");});
  it("חוסם קביעת יעד אישי לקוטף שאינו משובץ למשמרת",()=>{
    const x=setup();db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    const outsider=Number(db.prepare("INSERT INTO users(name,email,phone,role,password_hash) VALUES(?,?,?,?,?)").run("זר","outsider2@example.com","0500000005","PICKER","x").lastInsertRowid);
    expect(()=>new ShiftService(db).setOwnGoal(outsider,x.shift,[{unit:"KG",goal:5}],new Date("2026-08-01T00:00:00Z"))).toThrow("אינך משובץ");
  });
  it("מאפשר לקוטף לקבוע יעד אישי לפני תחילת המשמרת ולעדכן אותו",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    const before=new Date("2026-08-01T00:00:00Z");
    service.setOwnGoal(x.p2,x.shift,[{unit:"KG",goal:5}],before);
    expect(db.prepare("SELECT unit,goal FROM worker_goals WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({unit:"KG",goal:5});
    service.setOwnGoal(x.p2,x.shift,[{unit:"KG",goal:8},{unit:"CRATE_LARGE",goal:2}],before);
    expect(db.prepare("SELECT count(*) count FROM worker_goals WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({count:2});
  });
  it("חוסם קביעת יעד אישי אחרי תחילת המשמרת",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    expect(()=>service.setOwnGoal(x.p2,x.shift,[{unit:"KG",goal:5}],new Date("2026-08-10T04:30:00Z"))).toThrow("לפני תחילת המשמרת");
  });
  it("חוסם יעד לא חיובי או יחידת מידה כפולה ביעד אישי",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    const before=new Date("2026-08-01T00:00:00Z");
    expect(()=>service.setOwnGoal(x.p2,x.shift,[{unit:"KG",goal:0}],before)).toThrow("היעד אינו תקין");
    expect(()=>service.setOwnGoal(x.p2,x.shift,[{unit:"KG",goal:1},{unit:"KG",goal:2}],before)).toThrow("יחידת מידה כפולה");
  });
  it("מגביל את יחידות המידה ליעד אישי לפי מה שהמנהל הגדיר למשמרת",()=>{
    const x=setup();const service=new ShiftService(db);db.prepare("UPDATE shifts SET status='PUBLISHED' WHERE id=?").run(x.shift);
    db.prepare("INSERT INTO shift_goal_units(shift_id,unit) VALUES(?,?)").run(x.shift,"CRATE_LARGE");
    const before=new Date("2026-08-01T00:00:00Z");
    expect(()=>service.setOwnGoal(x.p2,x.shift,[{unit:"KG",goal:1}],before)).toThrow("יחידת מידה אינה זמינה");
    service.setOwnGoal(x.p2,x.shift,[{unit:"CRATE_LARGE",goal:3}],before);
    expect(db.prepare("SELECT unit,goal FROM worker_goals WHERE shift_id=? AND user_id=?").get(x.shift,x.p2)).toEqual({unit:"CRATE_LARGE",goal:3});
  });
});
