import { db } from "@/lib/server";
import { jerusalemDate } from "@/lib/dates";
import { isSameSite } from "@/lib/http";
import { handleMcpMessage } from "@/lib/mcp/server";
import { json, resourceMetadataUrl } from "@/lib/oauth-http";
import { OAuthService } from "@/lib/services/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_BODY = 64_000;

/** Admin MCP endpoint (read, add and update; no deletes) (Streamable HTTP, stateless, JSON responses). Requires an OAuth access token of an active admin. */
export async function POST(req: Request) {
  // Browsers send Origin; a page on another site must not reach this endpoint (DNS rebinding). Server-to-server calls send none.
  if (req.headers.get("origin") && !isSameSite(req)) return json({ error: "forbidden" }, 403);
  const header = req.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
  const user = new OAuthService(db()).authenticate(token);
  if (!user) {
    const challenge = `Bearer resource_metadata="${resourceMetadataUrl(req)}"${token ? ', error="invalid_token"' : ""}`;
    return json({ error: "unauthorized" }, 401, { "WWW-Authenticate": challenge });
  }
  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BODY) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request too large" } }, 413);
  let message: unknown;
  try { message = JSON.parse(text); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  if (Array.isArray(message)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batches are not supported" } }, 400);
  const reply = await handleMcpMessage(message, { db: db(), today: jerusalemDate(), actorId: user.id });
  return reply ? json(reply) : new Response(null, { status: 202 });
}

// No server-initiated stream and no sessions.
export function GET() { return new Response(null, { status: 405, headers: { Allow: "POST" } }); }
export function DELETE() { return new Response(null, { status: 405, headers: { Allow: "POST" } }); }
