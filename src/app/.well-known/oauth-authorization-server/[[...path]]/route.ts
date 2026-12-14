import { authorizationServerMetadata, json } from "@/lib/oauth-http";

export const runtime = "nodejs";
// Some clients append the resource path (RFC 8414 §3.1), so any suffix gets the same document.
export function GET(req: Request) { return json(authorizationServerMetadata(req), 200, { "Access-Control-Allow-Origin": "*" }); }
