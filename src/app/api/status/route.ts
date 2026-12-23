import { NextResponse } from "next/server";
import { MCP_TOOL_CATALOG } from "@/lib/mcp-tools";
import { getStorageMode } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const storageMode = getStorageMode();
  const authEnabled = Boolean(process.env.MCP_API_KEY?.trim());

  return NextResponse.json({
    storageMode,
    authEnabled,
    mcpPath: "/api/mcp",
    toolCount: MCP_TOOL_CATALOG.length,
    tools: MCP_TOOL_CATALOG,
  });
}
