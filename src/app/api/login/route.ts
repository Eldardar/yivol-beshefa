import { NextResponse } from "next/server";
import { AuthService, InactiveAccountError } from "@/lib/services/auth";
import { sessionCookieOptions } from "@/lib/session-cookie";
import { db } from "@/lib/server";
import { isSameSite, requestBodyIssue, requestUrl, trustedClientIp } from "@/lib/http";
import { safeReturnPath } from "@/lib/security";

export const runtime="nodejs";
const MAX_BODY=8_192;
export async function POST(req:Request){
 let next="/";
 try{
  if(!isSameSite(req))throw new Error("cross-site");
  if(requestBodyIssue(req,MAX_BODY,["application/x-www-form-urlencoded","multipart/form-data"]))throw new Error("body");
  const form=await req.formData();next=safeReturnPath(String(form.get("next")??""));const email=String(form.get("email")??""),password=String(form.get("password")??"");
  const session=await new AuthService(db()).login(email,password,trustedClientIp(req));
  // `next` returns to the page that asked for a login (the connector consent page); only same-site paths.
  const response=NextResponse.redirect(requestUrl(session.user.mustChangePassword?"/":next,req),303),cookie=sessionCookieOptions();
  response.cookies.set("yivol_session",session.token,cookie);response.cookies.set("yivol_csrf",session.csrf,cookie);return response;
 }catch(error){const keep=next==="/"?"":`&next=${encodeURIComponent(next)}`;return NextResponse.redirect(requestUrl(error instanceof InactiveAccountError?`/login?inactive=1${keep}`:`/login?error=1${keep}`,req),303);}
}
