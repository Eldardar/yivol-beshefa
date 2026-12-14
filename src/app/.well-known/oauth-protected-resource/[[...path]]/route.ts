import { json, protectedResourceMetadata } from "@/lib/oauth-http";

export const runtime = "nodejs";
// Served both bare and with the resource path appended (RFC 9728 §3.1).
export function GET(req: Request) { return json(protectedResourceMetadata(req), 200, { "Access-Control-Allow-Origin": "*" }); }
