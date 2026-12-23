import { Redis } from "@upstash/redis";
import { randomUUID } from "crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import type {
  CreateNoteInput,
  CreateTaskInput,
  Note,
  Priority,
  StorageMode,
  StoreData,
  Task,
  UpdateNoteInput,
  UpdateTaskInput,
} from "./types";

const REDIS_KEY = "task-note-mcp-hub:data:v1";
const LOCAL_DATA_DIR = path.join(process.cwd(), "data");
const LOCAL_DATA_FILE = path.join(LOCAL_DATA_DIR, "store.json");

function createSeedData(): StoreData {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  return {
    tasks: [
      {
        id: "task-welcome-1",
        title: "Deploy this hub to Vercel",
        description:
          "Push the repository to GitHub and import it in Vercel to get a live /api/mcp URL.",
        completed: false,
        priority: "high",
        dueDate: today,
        tags: ["deploy", "vercel"],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "task-welcome-2",
        title: "Connect /api/mcp to Claude",
        description:
          "Click the Connect Claude button above to copy the ready-made setup command or config.",
        completed: false,
        priority: "medium",
        dueDate: tomorrow,
        tags: ["mcp", "claude"],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "task-welcome-3",
        title: "Add your own custom MCP tool",
        description:
          "Open src/lib/mcp-tools.ts to register new tools for Claude.",
        completed: false,
        priority: "low",
        tags: ["mcp", "dev"],
        createdAt: now,
        updatedAt: now,
      },
    ],
    notes: [
      {
        id: "note-welcome-1",
        title: "How this MCP Hub works",
        content:
          "This app serves both a web dashboard and a Streamable HTTP MCP server at /api/mcp. Any task or note Claude creates via MCP shows up here automatically.",
        tags: ["guide", "mcp"],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "note-welcome-2",
        title: "Optional: Persistent Redis Storage",
        content:
          "In local development, data saves to data/store.json. On Vercel, connect Upstash Redis from the Vercel Marketplace (sets UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN) to persist data across serverless invocations.",
        tags: ["setup", "vercel"],
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

function getRedisClient(): Redis | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (!url || !token) return null;
  return new Redis({ url, token });
}

export function getStorageMode(): StorageMode {
  if (getRedisClient()) return "upstash-redis";
  if (!process.env.VERCEL) return "local-file";
  return "memory-ephemeral";
}

// Keep in-memory fallback on globalThis so it survives hot reloads inside one instance.
const globalForStore = globalThis as unknown as {
  __taskNoteHubMemory?: StoreData;
};

function normalizeTags(tags?: string[]): string[] {
  if (!tags) return [];
  return Array.from(
    new Set(
      tags
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length > 0)
        .slice(0, 12)
    )
  );
}

async function readStore(): Promise<StoreData> {
  const mode = getStorageMode();

  if (mode === "upstash-redis") {
    const redis = getRedisClient()!;
    const existing = await redis.get<StoreData>(REDIS_KEY);
    if (existing && Array.isArray(existing.tasks) && Array.isArray(existing.notes)) {
      return existing;
    }
    const seed = createSeedData();
    await redis.set(REDIS_KEY, seed);
    return seed;
  }

  if (mode === "local-file") {
    try {
      if (!existsSync(LOCAL_DATA_FILE)) {
        const seed = createSeedData();
        mkdirSync(LOCAL_DATA_DIR, { recursive: true });
        writeFileSync(LOCAL_DATA_FILE, JSON.stringify(seed, null, 2), "utf8");
        return seed;
      }
      const raw = readFileSync(LOCAL_DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as StoreData;
      if (Array.isArray(parsed.tasks) && Array.isArray(parsed.notes)) {
        return parsed;
      }
    } catch {
      // Fall back to re-seeding if file is corrupted
    }
    const seed = createSeedData();
    mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    writeFileSync(LOCAL_DATA_FILE, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }

  if (!globalForStore.__taskNoteHubMemory) {
    globalForStore.__taskNoteHubMemory = createSeedData();
  }
  return globalForStore.__taskNoteHubMemory;
}

async function writeStore(data: StoreData): Promise<void> {
  const mode = getStorageMode();

  if (mode === "upstash-redis") {
    const redis = getRedisClient()!;
    await redis.set(REDIS_KEY, data);
    return;
  }

  if (mode === "local-file") {
    mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    writeFileSync(LOCAL_DATA_FILE, JSON.stringify(data, null, 2), "utf8");
    return;
  }

  globalForStore.__taskNoteHubMemory = data;
}

export async function listTasks(filters?: {
  status?: "all" | "open" | "completed";
  priority?: Priority;
  tag?: string;
  search?: string;
}): Promise<Task[]> {
  const store = await readStore();
  let tasks = [...store.tasks];

  if (filters?.status === "open") {
    tasks = tasks.filter((t) => !t.completed);
  } else if (filters?.status === "completed") {
    tasks = tasks.filter((t) => t.completed);
  }

  if (filters?.priority) {
    tasks = tasks.filter((t) => t.priority === filters.priority);
  }

  if (filters?.tag) {
    const needle = filters.tag.trim().toLowerCase();
    tasks = tasks.filter((t) => t.tags.includes(needle));
  }

  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    tasks = tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.description?.toLowerCase().includes(q) ?? false) ||
        t.tags.some((tag) => tag.includes(q))
    );
  }

  const priorityRank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  tasks.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (priorityRank[a.priority] !== priorityRank[b.priority]) {
      return priorityRank[a.priority] - priorityRank[b.priority];
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return tasks;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const store = await readStore();
  const now = new Date().toISOString();
  const task: Task = {
    id: `task-${randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    description: input.description?.trim() || undefined,
    completed: false,
    priority: input.priority ?? "medium",
    dueDate: input.dueDate?.trim() || undefined,
    tags: normalizeTags(input.tags),
    createdAt: now,
    updatedAt: now,
  };
  store.tasks.unshift(task);
  await writeStore(store);
  return task;
}

export async function updateTask(
  id: string,
  input: UpdateTaskInput
): Promise<Task | null> {
  const store = await readStore();
  const index = store.tasks.findIndex((t) => t.id === id);
  if (index === -1) return null;

  const existing = store.tasks[index];
  const updated: Task = {
    ...existing,
    title: input.title !== undefined ? input.title.trim() : existing.title,
    description:
      input.description !== undefined
        ? input.description.trim() || undefined
        : existing.description,
    completed:
      input.completed !== undefined ? input.completed : existing.completed,
    priority: input.priority ?? existing.priority,
    dueDate:
      input.dueDate === null
        ? undefined
        : input.dueDate !== undefined
          ? input.dueDate.trim() || undefined
          : existing.dueDate,
    tags: input.tags !== undefined ? normalizeTags(input.tags) : existing.tags,
    updatedAt: new Date().toISOString(),
  };

  store.tasks[index] = updated;
  await writeStore(store);
  return updated;
}

export async function deleteTask(id: string): Promise<boolean> {
  const store = await readStore();
  const before = store.tasks.length;
  store.tasks = store.tasks.filter((t) => t.id !== id);
  if (store.tasks.length === before) return false;
  await writeStore(store);
  return true;
}

export async function listNotes(filters?: {
  tag?: string;
  search?: string;
}): Promise<Note[]> {
  const store = await readStore();
  let notes = [...store.notes];

  if (filters?.tag) {
    const needle = filters.tag.trim().toLowerCase();
    notes = notes.filter((n) => n.tags.includes(needle));
  }

  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    notes = notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((tag) => tag.includes(q))
    );
  }

  notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return notes;
}

export async function createNote(input: CreateNoteInput): Promise<Note> {
  const store = await readStore();
  const now = new Date().toISOString();
  const note: Note = {
    id: `note-${randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    content: input.content.trim(),
    tags: normalizeTags(input.tags),
    createdAt: now,
    updatedAt: now,
  };
  store.notes.unshift(note);
  await writeStore(store);
  return note;
}

export async function updateNote(
  id: string,
  input: UpdateNoteInput
): Promise<Note | null> {
  const store = await readStore();
  const index = store.notes.findIndex((n) => n.id === id);
  if (index === -1) return null;

  const existing = store.notes[index];
  const updated: Note = {
    ...existing,
    title: input.title !== undefined ? input.title.trim() : existing.title,
    content:
      input.content !== undefined ? input.content.trim() : existing.content,
    tags: input.tags !== undefined ? normalizeTags(input.tags) : existing.tags,
    updatedAt: new Date().toISOString(),
  };

  store.notes[index] = updated;
  await writeStore(store);
  return updated;
}

export async function deleteNote(id: string): Promise<boolean> {
  const store = await readStore();
  const before = store.notes.length;
  store.notes = store.notes.filter((n) => n.id !== id);
  if (store.notes.length === before) return false;
  await writeStore(store);
  return true;
}

export async function getWorkspaceSummary() {
  const store = await readStore();
  const today = new Date().toISOString().slice(0, 10);

  const openTasks = store.tasks.filter((t) => !t.completed);
  const completedTasks = store.tasks.filter((t) => t.completed);
  const overdueTasks = openTasks.filter((t) => t.dueDate && t.dueDate < today);
  const dueTodayTasks = openTasks.filter((t) => t.dueDate === today);

  const byPriority: Record<Priority, number> = {
    high: openTasks.filter((t) => t.priority === "high").length,
    medium: openTasks.filter((t) => t.priority === "medium").length,
    low: openTasks.filter((t) => t.priority === "low").length,
  };

  const recentNotes = [...store.notes]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)
    .map((n) => ({
      id: n.id,
      title: n.title,
      tags: n.tags,
      updatedAt: n.updatedAt,
    }));

  return {
    storageMode: getStorageMode(),
    counts: {
      totalTasks: store.tasks.length,
      openTasks: openTasks.length,
      completedTasks: completedTasks.length,
      overdueTasks: overdueTasks.length,
      dueTodayTasks: dueTodayTasks.length,
      totalNotes: store.notes.length,
    },
    openByPriority: byPriority,
    overdue: overdueTasks.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate })),
    dueToday: dueTodayTasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority })),
    recentNotes,
  };
}
