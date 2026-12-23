import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  createNote,
  createTask,
  deleteNote,
  deleteTask,
  getWorkspaceSummary,
  listNotes,
  listTasks,
  updateNote,
  updateTask,
} from "./store";
import type { ToolInfo } from "./types";

/**
 * Human-readable catalog shown in the web UI's "Connect Claude / MCP" drawer.
 * Keep this list in sync whenever you add a new tool in `registerMcpTools`.
 */
export const MCP_TOOL_CATALOG: ToolInfo[] = [
  {
    name: "list_tasks",
    description: "List tasks filtered by status, priority, tag, or search text.",
    category: "tasks",
  },
  {
    name: "create_task",
    description: "Create a new task with optional description, priority, due date, and tags.",
    category: "tasks",
  },
  {
    name: "update_task",
    description: "Update a task (mark complete, change title, priority, due date, or tags).",
    category: "tasks",
  },
  {
    name: "delete_task",
    description: "Delete a task by its ID.",
    category: "tasks",
  },
  {
    name: "list_notes",
    description: "List or search saved notes, optionally filtered by tag.",
    category: "notes",
  },
  {
    name: "create_note",
    description: "Create a new note with a title, content, and optional tags.",
    category: "notes",
  },
  {
    name: "update_note",
    description: "Update an existing note's title, content, or tags.",
    category: "notes",
  },
  {
    name: "delete_note",
    description: "Delete a note by its ID.",
    category: "notes",
  },
  {
    name: "get_workspace_summary",
    description: "Get counts of open, completed, overdue, and due-today tasks plus recent notes.",
    category: "summary",
  },
];

function jsonText(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

/**
 * Register all MCP tools on the server instance.
 *
 * To add your own custom tool:
 *   1. Call `server.tool("my_tool_name", "What it does", { ...zodSchema }, async (args) => { ... })`
 *   2. Add an entry to `MCP_TOOL_CATALOG` above so it appears in the dashboard.
 */
export function registerMcpTools(server: McpServer) {
  // ---------------- TASKS ----------------

  server.tool(
    "list_tasks",
    "List tasks in the workspace, optionally filtered by status, priority, tag, or search text.",
    {
      status: z
        .enum(["all", "open", "completed"])
        .default("all")
        .describe("Filter tasks by completion status."),
      priority: z
        .enum(["low", "medium", "high"])
        .optional()
        .describe("Optional priority filter."),
      tag: z.string().optional().describe("Optional single tag filter."),
      search: z
        .string()
        .optional()
        .describe("Optional case-insensitive search term matching title, description, or tags."),
    },
    async ({ status, priority, tag, search }) => {
      const tasks = await listTasks({ status, priority, tag, search });
      return jsonText({ count: tasks.length, tasks });
    }
  );

  server.tool(
    "create_task",
    "Create a new task in the workspace.",
    {
      title: z.string().min(1).max(200).describe("Short, clear task title."),
      description: z
        .string()
        .max(2000)
        .optional()
        .describe("Optional extra details for the task."),
      priority: z
        .enum(["low", "medium", "high"])
        .default("medium")
        .describe("Task priority level."),
      dueDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
        .optional()
        .describe("Optional due date in YYYY-MM-DD format."),
      tags: z
        .array(z.string())
        .optional()
        .describe("Optional tags like ['work', 'urgent']."),
    },
    async ({ title, description, priority, dueDate, tags }) => {
      const task = await createTask({ title, description, priority, dueDate, tags });
      return jsonText({ created: true, task });
    }
  );

  server.tool(
    "update_task",
    "Update an existing task (for example, mark it completed or change its due date).",
    {
      id: z.string().min(1).describe("The task ID (e.g. 'task-a1b2c3d4')."),
      title: z.string().min(1).max(200).optional().describe("Updated title."),
      description: z.string().max(2000).optional().describe("Updated description."),
      completed: z.boolean().optional().describe("Set true to complete or false to reopen."),
      priority: z.enum(["low", "medium", "high"]).optional().describe("Updated priority."),
      dueDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
        .nullable()
        .optional()
        .describe("Updated due date (YYYY-MM-DD) or null to clear."),
      tags: z.array(z.string()).optional().describe("Replacement list of tags."),
    },
    async ({ id, ...updates }) => {
      const task = await updateTask(id, updates);
      if (!task) {
        return {
          isError: true,
          ...jsonText({ error: `Task '${id}' not found.` }),
        };
      }
      return jsonText({ updated: true, task });
    }
  );

  server.tool(
    "delete_task",
    "Permanently delete a task by its ID.",
    {
      id: z.string().min(1).describe("The task ID to delete."),
    },
    async ({ id }) => {
      const deleted = await deleteTask(id);
      if (!deleted) {
        return {
          isError: true,
          ...jsonText({ error: `Task '${id}' not found.` }),
        };
      }
      return jsonText({ deleted: true, id });
    }
  );

  // ---------------- NOTES ----------------

  server.tool(
    "list_notes",
    "List or search saved notes in the workspace.",
    {
      tag: z.string().optional().describe("Optional single tag filter."),
      search: z
        .string()
        .optional()
        .describe("Optional case-insensitive search term matching title, content, or tags."),
    },
    async ({ tag, search }) => {
      const notes = await listNotes({ tag, search });
      return jsonText({ count: notes.length, notes });
    }
  );

  server.tool(
    "create_note",
    "Create a new note in the workspace.",
    {
      title: z.string().min(1).max(200).describe("Note title."),
      content: z.string().min(1).max(10000).describe("Main note body text."),
      tags: z.array(z.string()).optional().describe("Optional tags like ['ideas', 'meeting']."),
    },
    async ({ title, content, tags }) => {
      const note = await createNote({ title, content, tags });
      return jsonText({ created: true, note });
    }
  );

  server.tool(
    "update_note",
    "Update an existing note's title, content, or tags.",
    {
      id: z.string().min(1).describe("The note ID (e.g. 'note-a1b2c3d4')."),
      title: z.string().min(1).max(200).optional().describe("Updated note title."),
      content: z.string().min(1).max(10000).optional().describe("Updated note content."),
      tags: z.array(z.string()).optional().describe("Replacement list of tags."),
    },
    async ({ id, ...updates }) => {
      const note = await updateNote(id, updates);
      if (!note) {
        return {
          isError: true,
          ...jsonText({ error: `Note '${id}' not found.` }),
        };
      }
      return jsonText({ updated: true, note });
    }
  );

  server.tool(
    "delete_note",
    "Permanently delete a note by its ID.",
    {
      id: z.string().min(1).describe("The note ID to delete."),
    },
    async ({ id }) => {
      const deleted = await deleteNote(id);
      if (!deleted) {
        return {
          isError: true,
          ...jsonText({ error: `Note '${id}' not found.` }),
        };
      }
      return jsonText({ deleted: true, id });
    }
  );

  // ---------------- SUMMARY ----------------

  server.tool(
    "get_workspace_summary",
    "Get a quick overview of open, completed, overdue, and due-today tasks plus recent notes.",
    {},
    async () => {
      const summary = await getWorkspaceSummary();
      return jsonText(summary);
    }
  );
}
