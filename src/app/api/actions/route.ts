import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/server";
import type { AppDb } from "@/lib/db";
import { AuthService } from "@/lib/services/auth";
import { AdminService, type ManagedEntity } from "@/lib/services/admin";
import { PickerService } from "@/lib/services/picker";
import { SchedulingService } from "@/lib/services/scheduling";
import { VillageService } from "@/lib/services/villages";
import { GuestBookingService } from "@/lib/services/guest-bookings";
import { AdminNotificationEmailService } from "@/lib/services/admin-notification-emails";
import { sendBookingStatusEmail } from "@/lib/booking-emails";
import { AdminEventService } from "@/lib/services/admin-events";
import { ShiftService } from "@/lib/services/shifts";
import { SignupService } from "@/lib/services/signup";
import { pushToUsers } from "@/lib/push";
import { sendAccountApprovedEmail } from "@/lib/email";
import { farmSchema, plantationFieldSchema, shiftReportSchema, shiftResultSchema, shiftSchema, unitSchema, userUpdateSchema, vehicleSchema, workerGoalSchema, workerHoursSchema } from "@/lib/schemas";
import { UNITS, type Unit } from "@/lib/units";
import { requestBodyIssue, requestUrl } from "@/lib/http";
import { isMapsLink, locationCoordinates, type Coordinates } from "@/lib/geo";
import { paidHours } from "@/lib/hours";
import { WORKER_STATUSES } from "@/lib/worker-status";
import { FARM_STATUSES } from "@/lib/farm-status";
import { setFarmStatus } from "@/lib/services/farm-status";

export const runtime="nodejs";
const positiveId=z.coerce.number().int().positive();
const UNRESOLVED_LOCATION_WARNING="לא ניתן היה לחלץ קואורדינטות מקישור המיקום";
type StoredLocation={location:string;latitude:number|null;longitude:number|null};
const activeSchema=z.enum(["0","1"]);
const entitySchema=z.enum(["USER","FARM","PLANTATION_FIELD","VEHICLE","VILLAGE"]);

function locationWarning(location:string,coordinates:Coordinates|null):string {
  return isMapsLink(location)&&!coordinates?UNRESOLVED_LOCATION_WARNING:"";
}

// הכנסת החברה ליחידה: שדה companyRate_<UNIT> לכל יחידה; ריק = אין תעריף ליחידה זו
function companyRatesFromForm(form:FormData):Array<{unit:Unit;rateNis:string}> {
  return UNITS.flatMap(unit=>{const value=String(form.get(`companyRate_${unit}`)??"").trim();return value?[{unit,rateNis:value}]:[];});
}

function saveCompanyRates(database:AppDb,fieldId:number,rates:Array<{unit:Unit;rateNis:number}>):void {
  database.prepare("DELETE FROM field_company_rates WHERE field_id=?").run(fieldId);
  const insert=database.prepare("INSERT INTO field_company_rates(field_id,unit,rate_nis) VALUES(?,?,?)");
  for(const r of rates)insert.run(fieldId,r.unit,r.rateNis);
}

function destination(action:string,form:FormData):string {
  if(action==="setActive"||action==="delete"){const entity=form.get("entity");if(entity==="USER")return "/admin/users?saved=1";if(entity==="VEHICLE")return "/admin/transport?saved=1";if(entity==="VILLAGE")return "/admin/villages?saved=1";return "/admin/resources?saved=1";}
  if(action.startsWith("adminEvent")){const match=/^(\d{4})-(\d{2})-\d{2}$/.exec(String(form.get("startDate")??""));return match?`/calendar?saved=1&y=${match[1]}&m=${Number(match[2])}`:"/calendar?saved=1";}
  if(action==="userUpdate"||action==="approveSignup"||action==="setWorkerStatus")return "/admin/users?saved=1";
  if(action.startsWith("vehicle"))return "/admin/transport?saved=1";
  if(action.startsWith("village"))return "/admin/villages?saved=1";
  if(action==="bookingAlerts")return "/account?bookingAlertsSaved=1";
  if(action==="adminNotificationEmails")return "/account?adminEmailsSaved=1";
  if(action.startsWith("booking"))return "/admin/bookings?saved=1";
  if(action.startsWith("farm")||action==="setFarmStatus"||action.startsWith("plantationField"))return "/admin/resources?saved=1";
  if(action==="quantities")return `/admin/shifts?saved=1&shift=${Number(form.get("shiftId"))||""}`;
  if(action.startsWith("shift"))return "/admin/shifts?saved=1";
  if(action==="selfReport")return "/history?saved=1";
  if(action==="workerGoalSet")return "/assignments?saved=1";
  if(action==="readNotification"||action==="readAllNotifications")return "/notifications";
  if(action==="broadcastNotification")return "/admin/notifications?saved=1";
  if(action==="cancelScheduledNotification")return "/admin/notifications?saved=1";
  return "/";
}

export async function POST(req:Request){
  const jar=await cookies();const token=jar.get("yivol_session")?.value??"";
  const database=db();const auth=new AuthService(database);const user=auth.authenticate(token);
  if(!user)return NextResponse.redirect(requestUrl("/login",req),303);
  if(user.mustChangePassword)return NextResponse.redirect(requestUrl("/change-password",req),303);
  const bodyIssue=requestBodyIssue(req,65_536,["application/x-www-form-urlencoded","multipart/form-data"]);if(bodyIssue)return NextResponse.json({error:bodyIssue.message},{status:bodyIssue.status});
  const form=await req.formData();const action=String(form.get("action")??"");const csrf=String(form.get("csrf")??"");
  let warning="";let sent=-1;try{
    auth.assertCsrf(token,csrf);
    if(action==="farmCreate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const input=farmSchema.parse({name:form.get("name"),contactPerson:form.get("contact"),phone:form.get("phone"),address:form.get("address"),navigationUrl:form.get("navigation")??"",notes:form.get("notes")??""});
      database.transaction(()=>{const result=database.prepare("INSERT INTO farms(name,contact_person,phone,address,navigation_link,notes) VALUES(?,?,?,?,?,?)").run(input.name,input.contactPerson,input.phone,input.address,input.navigationUrl||null,input.notes);database.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(user.id,"CREATE","FARM",Number(result.lastInsertRowid));})();
    }else if(action==="farmUpdate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const farmId=positiveId.parse(form.get("farmId"));
      const input=farmSchema.parse({name:form.get("name"),contactPerson:form.get("contact"),phone:form.get("phone"),address:form.get("address"),navigationUrl:form.get("navigation")??"",notes:form.get("notes")??""});
      database.transaction(()=>{const result=database.prepare("UPDATE farms SET name=?,contact_person=?,phone=?,address=?,navigation_link=?,notes=? WHERE id=?").run(input.name,input.contactPerson,input.phone,input.address,input.navigationUrl||null,input.notes,farmId);if(result.changes!==1)throw new Error("החקלאי לא נמצא");database.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(user.id,"UPDATE","FARM",farmId);})();
    }else if(action==="plantationFieldCreate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const input=plantationFieldSchema.parse({farmId:form.get("farmId"),name:form.get("name"),fruitType:form.get("fruitType"),fruitSubtype:form.get("fruitSubtype"),size:form.get("size")??"",location:form.get("location")??"",details:form.get("details")??"",companyRates:companyRatesFromForm(form)});
      const coordinates=await locationCoordinates(undefined,input.location);warning=locationWarning(input.location,coordinates);
      database.transaction(()=>{const farm=database.prepare("SELECT active FROM farms WHERE id=?").get(input.farmId) as {active:number}|undefined;if(!farm?.active)throw new Error("החקלאי אינו פעיל");const result=database.prepare("INSERT INTO plantation_fields(farm_id,name,fruit_type,fruit_subtype,size,location,latitude,longitude,details) VALUES(?,?,?,?,?,?,?,?,?)").run(input.farmId,input.name,input.fruitType,input.fruitSubtype,input.size,input.location,coordinates?.latitude??null,coordinates?.longitude??null,input.details);saveCompanyRates(database,Number(result.lastInsertRowid),input.companyRates);database.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(user.id,"CREATE","PLANTATION_FIELD",Number(result.lastInsertRowid));})();
    }else if(action==="plantationFieldUpdate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const fieldId=positiveId.parse(form.get("fieldId"));
      const input=plantationFieldSchema.parse({farmId:form.get("farmId"),name:form.get("name"),fruitType:form.get("fruitType"),fruitSubtype:form.get("fruitSubtype"),size:form.get("size")??"",location:form.get("location")??"",details:form.get("details")??"",companyRates:companyRatesFromForm(form)});
      const previous=database.prepare("SELECT location,latitude,longitude FROM plantation_fields WHERE id=? AND farm_id=?").get(fieldId,input.farmId) as StoredLocation|undefined;
      const coordinates=await locationCoordinates(previous,input.location);warning=locationWarning(input.location,coordinates);
      database.transaction(()=>{const result=database.prepare("UPDATE plantation_fields SET name=?,fruit_type=?,fruit_subtype=?,size=?,location=?,latitude=?,longitude=?,details=? WHERE id=? AND farm_id=?").run(input.name,input.fruitType,input.fruitSubtype,input.size,input.location,coordinates?.latitude??null,coordinates?.longitude??null,input.details,fieldId,input.farmId);if(result.changes!==1)throw new Error("החלקה לא נמצאה");saveCompanyRates(database,fieldId,input.companyRates);database.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(user.id,"UPDATE","PLANTATION_FIELD",fieldId);})();
    }else if(action==="vehicleCreate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const input=vehicleSchema.parse({number:form.get("number"),name:form.get("name"),fuelConsumption:form.get("fuelConsumption")??"",notes:form.get("notes")??""});
      database.transaction(()=>{const result=database.prepare("INSERT INTO vehicles(number,name,fuel_consumption,notes) VALUES(?,?,?,?)").run(input.number,input.name,input.fuelConsumption,input.notes);database.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(user.id,"CREATE","VEHICLE",Number(result.lastInsertRowid));})();
    }else if(action==="vehicleUpdate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const vehicleId=positiveId.parse(form.get("vehicleId"));
      const input=vehicleSchema.parse({number:form.get("number"),name:form.get("name"),fuelConsumption:form.get("fuelConsumption")??"",notes:form.get("notes")??""});
      database.transaction(()=>{const result=database.prepare("UPDATE vehicles SET number=?,name=?,fuel_consumption=?,notes=? WHERE id=?").run(input.number,input.name,input.fuelConsumption,input.notes,vehicleId);if(result.changes!==1)throw new Error("הרכב לא נמצא");database.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(user.id,"UPDATE","VEHICLE",vehicleId);})();
    }else if(action==="villageCreate"||action==="villageUpdate"){
      const villageId=action==="villageUpdate"?positiveId.parse(form.get("villageId")):null;
      const optionIds=form.getAll("optionId");const optionNames=form.getAll("optionName");const optionDescriptions=form.getAll("optionDescription");const optionCosts=form.getAll("optionCost");
      const guest=(field:string)=>form.getAll(field);const [published,guestDescriptions,guestPrices,guestUnits,guestMaxPeople,guestFreeNights]=["optionGuestPublished","optionGuestDescription","optionGuestPrice","optionGuestUnits","optionGuestMaxPeople","optionGuestFreeNight"].map(guest) as FormDataEntryValue[][];
      const sleepingOptions=optionNames.map((name,i)=>({id:optionIds[i]??"",name,description:optionDescriptions[i]??"",costPerDay:optionCosts[i],guestPublished:published![i]??"0",guestDescription:guestDescriptions![i]??"",guestPrice:guestPrices![i]??"",guestUnits:guestUnits![i]??"",guestMaxPeople:guestMaxPeople![i]??"",guestSecondNightFree:guestFreeNights![i]??"1"}));
      const location=String(form.get("location")??"").trim();
      const previous=villageId===null?undefined:database.prepare("SELECT location,latitude,longitude FROM villages WHERE id=?").get(villageId) as StoredLocation|undefined;
      const coordinates=user.role==="ADMIN"?await locationCoordinates(previous,location):null;warning=locationWarning(location,coordinates);
      new VillageService(database).save(user.id,villageId,{name:form.get("name"),description:form.get("description")??"",location,sleepingOptions,availableMonths:form.getAll("months")},coordinates);
    }else if(action==="bookingConfirm"||action==="bookingCancel"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const booking=new GuestBookingService(database).setStatus(user.id,positiveId.parse(form.get("bookingId")),action==="bookingConfirm"?"CONFIRMED":"CANCELLED");
      await sendBookingStatusEmail(booking).catch(error=>console.error("שליחת דוא״ל עדכון הזמנה נכשלה",error));
    }else if(action==="bookingAlerts"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      new GuestBookingService(database).saveAlertSettings(user.id,{push:form.get("push")==="1",email:form.get("email")==="1"});
    }else if(action==="adminNotificationEmails"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      new AdminNotificationEmailService(database).save(user.id,form.getAll("notificationEmail"));
    }else if(action==="adminEventCreate"||action==="adminEventUpdate"){
      const eventId=action==="adminEventUpdate"?positiveId.parse(form.get("eventId")):null;
      new AdminEventService(database).save(user.id,eventId,{name:form.get("name"),startDate:form.get("startDate"),endDate:form.get("endDate"),isPublished:form.get("isPublished")==="1",details:form.get("details")??""});
    }else if(action==="adminEventDelete"){
      new AdminEventService(database).delete(user.id,positiveId.parse(form.get("eventId")));
    }else if(action==="userUpdate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const targetId=positiveId.parse(form.get("userId"));
      const input=userUpdateSchema.parse({name:form.get("name"),email:form.get("email"),phone:form.get("phone"),nationalId:form.get("nationalId")??"",notes:form.get("notes")??""});
      database.transaction(()=>{
        const target=database.prepare("SELECT role FROM users WHERE id=?").get(targetId) as {role:string}|undefined;
        if(!target)throw new Error("המשתמש לא נמצא");
        if(target.role==="PICKER"&&!input.nationalId)throw new Error("תעודת זהות נדרשת");
        const result=database.prepare("UPDATE users SET name=?,email=?,phone=?,national_id=?,notes=? WHERE id=?").run(input.name,input.email,input.phone,input.nationalId||null,input.notes,targetId);
        if(result.changes!==1)throw new Error("המשתמש לא נמצא");
        database.prepare("INSERT INTO audit_events(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)").run(user.id,"UPDATE","USER",targetId);
      })();
    }else if(action==="setActive"){
      const entity=entitySchema.parse(form.get("entity")) as ManagedEntity;const entityId=positiveId.parse(form.get("entityId"));const active=activeSchema.parse(form.get("active"))==="1";
      new AdminService(database).setActive(user.id,entity,entityId,active);
    }else if(action==="setWorkerStatus"){
      const userId=positiveId.parse(form.get("userId"));const status=z.enum(WORKER_STATUSES).parse(form.get("status"));
      new AdminService(database).setWorkerStatus(user.id,userId,status);
    }else if(action==="setFarmStatus"){
      const farmId=positiveId.parse(form.get("farmId"));const status=z.enum(FARM_STATUSES).parse(form.get("status"));
      setFarmStatus(database,user.id,farmId,status);
    }else if(action==="approveSignup"){
      const targetId=positiveId.parse(form.get("userId"));
      const result=new SignupService(database).approve(user.id,targetId);
      await pushToUsers(database,result.push);
      if(result.activated)await sendAccountApprovedEmail(result.email,result.name,requestUrl("/login",req).toString()).catch(error=>console.error("שליחת דוא״ל אישור חשבון נכשלה",error));
    }else if(action==="delete"){
      const entity=entitySchema.parse(form.get("entity")) as ManagedEntity;const entityId=positiveId.parse(form.get("entityId"));
      new AdminService(database).deleteEntity(user.id,entity,entityId);
    }else if(action==="shiftCreate"||action==="shiftUpdate"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const goalUnits=form.getAll("goalUnit");const goalQtys=form.getAll("goalQty");
      const actualUnits=form.getAll("actualUnit");const actualQtys=form.getAll("actualQty");
      const actualByUnit=new Map(actualUnits.map((unit,i)=>[String(unit),actualQtys[i]]));
      const goals=goalUnits.map((unit,i)=>({unit,goal:goalQtys[i],actual:actualByUnit.get(String(unit))??""}));
      const personalGoalUnits=form.getAll("personalGoalUnits");
      const multiDates=action==="shiftCreate"&&form.get("multiDate")==="1"?form.getAll("dates").map(String):null;
      if(multiDates&&!multiDates.length)throw new Error("יש לבחור לפחות תאריך אחד");
      const input=shiftSchema.parse({date:multiDates?(multiDates[0]??""):form.get("date"),startTime:form.get("startTime"),endTime:form.get("endTime"),plantationFieldId:form.get("plantationFieldId"),pickerIds:form.getAll("pickerIds"),leaderId:form.get("leaderId"),vehicleIds:form.getAll("vehicleIds"),goals,personalGoalUnits,notes:form.get("notes")??""});
      const options={allowLeaderConflict:form.get("overrideLeaderConflict")==="1"};
      const scheduling=new SchedulingService(database);
      const result=multiDates?scheduling.createShifts(user.id,input,multiDates,options):action==="shiftCreate"?scheduling.createShift(user.id,input,options):scheduling.updateShift(user.id,positiveId.parse(form.get("shiftId")),input,options);warning=result.warnings.join(" · ");
    }else if(action==="shiftTransition"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      const target=z.enum(["DRAFT","PUBLISHED","COMPLETED","CANCELLED"]).parse(form.get("target"));
      const resultUnits=form.getAll("resultUnit");const resultQtys=form.getAll("resultQty");
      const results=target==="COMPLETED"?shiftResultSchema.parse(resultUnits.map((unit,i)=>({unit,result:resultQtys[i]}))):undefined;
      const options={allowLeaderConflict:form.get("overrideLeaderConflict")==="1",results};
      warning=new ShiftService(database).transition(user.id,positiveId.parse(form.get("shiftId")),target,options).join(" · ");
    }else if(action==="quantities"){
      const shiftId=positiveId.parse(form.get("shiftId"));const entries:Array<{userId:number;quantity:number;unit:Unit}>=[];
      const userIds=new Set<string>();for(const key of form.keys()){const match=/^qty_(\d+)$/.exec(key);if(match)userIds.add(match[1]!);}
      for(const uid of userIds){const qtys=form.getAll(`qty_${uid}`);const units=form.getAll(`unit_${uid}`);for(let i=0;i<qtys.length;i++){const qty=String(qtys[i]??"").trim(),unit=String(units[i]??"");if(!qty)continue;if(!unit)throw new Error("יש לבחור יחידת מידה לכל כמות שהוזנה");entries.push({userId:positiveId.parse(uid),quantity:z.coerce.number().finite().nonnegative().max(1_000_000).parse(qty),unit:unitSchema.parse(unit)});}}
      const hourUserIds=new Set<string>();for(const key of form.keys()){const match=/^hoursStart_(\d+)$/.exec(key);if(match)hourUserIds.add(match[1]!);}
      const hours=[...hourUserIds].filter(uid=>form.get(`hoursStart_${uid}`)&&form.get(`hoursEnd_${uid}`)).map(uid=>workerHoursSchema.parse({userId:uid,startTime:form.get(`hoursStart_${uid}`),endTime:form.get(`hoursEnd_${uid}`)}));
      const report=shiftReportSchema.parse({teamLeaderDetails:form.get("teamLeaderDetails")??""});
      new ShiftService(database).saveQuantities(user.id,shiftId,entries,report,hours);
    }else if(action==="selfReport"){
      const shiftId=positiveId.parse(form.get("shiftId"));
      const qtys=form.getAll("qty");const units=form.getAll("unit");
      const entries=qtys.map((qty,i)=>({quantity:z.coerce.number().finite().nonnegative().max(1_000_000).parse(qty),unit:unitSchema.parse(units[i])}));
      const hours=form.get("hoursStart")&&form.get("hoursEnd")?workerHoursSchema.parse({userId:user.id,startTime:form.get("hoursStart"),endTime:form.get("hoursEnd")}):undefined;
      if(hours)for(const entry of entries)if(entry.unit==="HOURS")entry.quantity=paidHours(hours.startTime,hours.endTime);
      new ShiftService(database).reportOwnQuantities(user.id,shiftId,entries,hours);
    }else if(action==="workerGoalSet"){
      const shiftId=positiveId.parse(form.get("shiftId"));
      const units=form.getAll("goalUnit");const qtys=form.getAll("goalQty");
      const entries=workerGoalSchema.parse(units.map((unit,i)=>({unit,goal:qtys[i]})));
      new ShiftService(database).setOwnGoal(user.id,shiftId,entries);
    }else if(action==="broadcastNotification"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      sent=await new AdminService(database).broadcastNotification(user.id,{title:form.get("title"),body:form.get("body")});
    }else if(action==="cancelScheduledNotification"){
      if(user.role!=="ADMIN")throw new Error("אין הרשאה");
      new AdminService(database).cancelScheduledNotification(user.id,positiveId.parse(form.get("scheduledNotificationId")));
    }else if(action==="readNotification"){
      new PickerService(database).markRead(user.id,positiveId.parse(form.get("notificationId")));
    }else if(action==="readAllNotifications"){
      new PickerService(database).markAllRead(user.id);
    }else throw new Error("פעולה אינה מוכרת");
    const redirect=requestUrl(destination(action,form),req);if(warning)redirect.searchParams.set("warning",warning);if(sent>=0)redirect.searchParams.set("sent",String(sent));return NextResponse.redirect(redirect,303);
  }catch(error){
    const message=error instanceof z.ZodError?(error.issues[0]?.message??"קלט אינו תקין"):error instanceof Error?error.message:"הפעולה נכשלה";
    return NextResponse.redirect(requestUrl(`${destination(action,form).split("?")[0]}?error=${encodeURIComponent(message)}`,req),303);
  }
}
