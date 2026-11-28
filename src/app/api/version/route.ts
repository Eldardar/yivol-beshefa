import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export function GET() {
  return NextResponse.json({ id: process.env.APP_DEPLOYMENT_ID ?? "" }, { headers: { "Cache-Control": "no-store" } });
}
