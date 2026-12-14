import { callTool, listTools, ToolInputError, type ToolContext } from "@/lib/mcp/tools";

// Minimal stateless MCP server (Streamable HTTP transport, JSON responses only): one JSON-RPC message in, one out.
// Only tools are offered, and every tool is read-only.

export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
const SERVER_INFO = { name: "yivol-beshefa-admin", title: "יבול בשפע · ניהול", version: "1.0.0" };
const INSTRUCTIONS =
  "Read-only access to the יבול בשפע farm-labour admin panel (Hebrew data, amounts in ILS, dates in Asia/Jerusalem). " +
  "Start with get_overview for what needs attention. Periods follow the admin pages: view=all|year|month|custom. " +
  "These tools cannot change anything; for changes, point the admin to the matching admin page.";

type JsonRpcId = string | number | null;
export type JsonRpcResponse = { jsonrpc: "2.0"; id: JsonRpcId; result?: unknown; error?: { code: number; message: string } };

const error = (id: JsonRpcId, code: number, message: string): JsonRpcResponse => ({ jsonrpc: "2.0", id, error: { code, message } });

/** Handles one JSON-RPC message. Returns undefined for notifications, which get no reply. */
export function handleMcpMessage(message: unknown, ctx: ToolContext): JsonRpcResponse | undefined {
  if (!message || typeof message !== "object" || Array.isArray(message)) return error(null, -32600, "Invalid Request");
  const { jsonrpc, id, method, params } = message as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
  const validId = typeof id === "string" || typeof id === "number";
  if (jsonrpc !== "2.0" || typeof method !== "string") return error(validId ? id : null, -32600, "Invalid Request");
  // Notifications (initialized, cancelled…) and responses from the client need no answer.
  if (id === undefined) return undefined;
  if (!validId) return error(null, -32600, "Invalid Request");
  const p = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;

  switch (method) {
    case "initialize": {
      const requested = typeof p.protocolVersion === "string" ? p.protocolVersion : "";
      const protocolVersion = (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested) ? requested : SUPPORTED_PROTOCOL_VERSIONS[0];
      return { jsonrpc: "2.0", id, result: { protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS } };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: listTools() } };
    case "tools/call": {
      if (typeof p.name !== "string") return error(id, -32602, "Missing tool name");
      try {
        const output = callTool(p.name, p.arguments, ctx);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(output) }], isError: false } };
      } catch (e) {
        if (e instanceof ToolInputError && e.message.startsWith("Unknown tool")) return error(id, -32602, e.message);
        if (e instanceof ToolInputError) return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Invalid arguments: ${e.message}` }], isError: true } };
        console.error("mcp tool", p.name, e);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: "The tool failed on the server." }], isError: true } };
      }
    }
    default:
      return error(id, -32601, `Method not found: ${method}`);
  }
}
