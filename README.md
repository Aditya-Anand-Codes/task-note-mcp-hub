# Task & Note MCP Hub

A clean Next.js dashboard for **tasks & quick notes** with a built-in **remote MCP server** (`/api/mcp`). Deploy it via **GitHub → Vercel**, then connect it to **Claude** so you can manage your tasks and notes directly from chat and see updates live in the web UI.

---

## Features

- **Web UI**: Create, complete, filter, search, and delete tasks and notes (auto-syncs every 5s while open).
- **MCP Endpoint (`/api/mcp`)**: Stateless Streamable HTTP MCP server powered by `mcp-handler` + `@modelcontextprotocol/sdk`.
- **9 Starter MCP Tools**:
  - `list_tasks`, `create_task`, `update_task`, `delete_task`
  - `list_notes`, `create_note`, `update_note`, `delete_note`
  - `get_workspace_summary`
- **Smart Storage Layer** (`src/lib/store.ts`):
  - **Production (Vercel + Upstash Redis)**: Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (one-click from Vercel Marketplace).
  - **Local Dev**: Automatically persists to `./data/store.json` (zero setup).
  - **Vercel Without Redis**: Falls back to in-memory demo storage (resets on cold starts).
- **Optional Auth**: Set `MCP_API_KEY` to require `Authorization: Bearer <MCP_API_KEY>` on `/api/mcp`.

---

## 1. Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Connect Claude** to see your local MCP URL and registered tools.

---

## 2. Add Your Own MCP Tools

All tools live in one file: **`src/lib/mcp-tools.ts`**.

1. Inside `registerMcpTools(server)`, add a new `server.tool(...)` block:
   ```ts
   server.tool(
     "list_overdue_tasks",
     "Return only open tasks whose due date is in the past.",
     {},
     async () => {
       const today = new Date().toISOString().slice(0, 10);
       const tasks = await listTasks({ status: "open" });
       const overdue = tasks.filter((t) => t.dueDate && t.dueDate < today);
       return jsonText({ count: overdue.length, overdue });
     }
   );
   ```
2. Add a matching entry to `MCP_TOOL_CATALOG` in the same file so it shows up in the UI modal.
3. Commit and push to GitHub—Vercel auto-redeploys your updated MCP server.

---

## 3. Deploy via GitHub & Vercel

1. Create a new repository on [GitHub](https://github.com/new).
2. Push this project:
   ```bash
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git branch -M main
   git push -u origin main
   ```
3. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
4. *(Recommended)* In Vercel → **Storage** (or Marketplace), connect **Upstash Redis** so tasks & notes persist permanently.
5. *(Recommended)* In Vercel → **Settings → Environment Variables**, add `MCP_API_KEY` with a strong random secret to protect `/api/mcp`.
6. Click **Deploy**. Your MCP endpoint is live at:
   ```
   https://<your-project>.vercel.app/api/mcp
   ```

---

## 4. Connect to Claude

### Claude Code CLI
```bash
claude mcp add --transport http task-note-hub https://<your-project>.vercel.app/api/mcp
```
*(If you enabled `MCP_API_KEY`, append `--header "Authorization: Bearer YOUR_MCP_API_KEY"`.)*

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "task-note-hub": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://<your-project>.vercel.app/api/mcp"
      ]
    }
  }
}
```
*(If you enabled `MCP_API_KEY`, add `"--header", "Authorization: Bearer YOUR_MCP_API_KEY"` to `args`.)*

### Example Prompts to Try in Claude
- *"Create a high priority task to review my Vercel deployment tomorrow, tagged deploy."*
- *"Summarize my open tasks and tell me what's overdue."*
- *"Save a note titled 'MCP Ideas' listing 3 custom tools I should add next."*
- *"Mark the welcome deploy task as completed."*
