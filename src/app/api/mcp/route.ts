import { timingSafeEqual } from "crypto";
import { createMcpHandler } from "mcp-handler";
import { registerMcpTools } from "@/lib/mcp-tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const mcpHandler = createMcpHandler(
  (server) => {
    registerMcpTools(server);
  },
  {
    serverInfo: {
      name: "task-note-mcp-hub",
      version: "1.0.0",
    },
  },
  {
    basePath: "/api",
    maxDuration: 60,
    disableSse: true,
    verboseLogs: process.env.NODE_ENV === "development",
  }
);

function isAuthorized(request: Request): boolean {
  const expectedKey = process.env.MCP_API_KEY?.trim();
  if (!expectedKey) return true;

  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  const provided = Buffer.from(match[1].trim(), "utf8");
  const expected = Buffer.from(expectedKey, "utf8");
  if (provided.length !== expected.length) return false;

  return timingSafeEqual(provided, expected);
}

async function handleRequest(request: Request): Promise<Response> {
  if (!isAuthorized(request)) {
    return new Response(
      JSON.stringify({
        error: "Unauthorized",
        message: "Provide a valid Authorization: Bearer <MCP_API_KEY> header.",
      }),
      {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "WWW-Authenticate": 'Bearer realm="task-note-mcp-hub"',
        },
      }
    );
  }

  return mcpHandler(request);
}

export { handleRequest as GET, handleRequest as POST, handleRequest as DELETE };
