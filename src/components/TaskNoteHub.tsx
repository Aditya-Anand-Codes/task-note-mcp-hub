"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Database,
  FileText,
  KeyRound,
  Layers,
  ListTodo,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import type { Note, Priority, StorageMode, Task, ToolInfo } from "@/lib/types";

interface StatusPayload {
  storageMode: StorageMode;
  authEnabled: boolean;
  mcpPath: string;
  toolCount: number;
  tools: ToolInfo[];
}

const PRIORITY_STYLES: Record<Priority, string> = {
  high: "bg-rose-50 text-rose-700 border-rose-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-slate-100 text-slate-600 border-slate-200",
};

const STORAGE_LABELS: Record<StorageMode, { label: string; tone: string }> = {
  "upstash-redis": {
    label: "Upstash Redis",
    tone: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  "local-file": {
    label: "Local JSON",
    tone: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  "memory-ephemeral": {
    label: "In-Memory Demo",
    tone: "bg-amber-50 text-amber-700 border-amber-200",
  },
};

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

export default function TaskNoteHub() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<"tasks" | "notes">("tasks");
  const [taskFilter, setTaskFilter] = useState<"all" | "open" | "completed">("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Task composer
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<Priority>("medium");
  const [newTaskDue, setNewTaskDue] = useState("");
  const [newTaskTags, setNewTaskTags] = useState("");
  const [showTaskDetails, setShowTaskDetails] = useState(false);
  const [savingTask, setSavingTask] = useState(false);

  // Note composer
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [newNoteTags, setNewNoteTags] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  // MCP modal
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [origin, setOrigin] = useState("https://your-project.vercel.app");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const fetchAll = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [tasksRes, notesRes, statusRes] = await Promise.all([
        fetch("/api/tasks", { cache: "no-store" }),
        fetch("/api/notes", { cache: "no-store" }),
        fetch("/api/status", { cache: "no-store" }),
      ]);

      if (!tasksRes.ok || !notesRes.ok || !statusRes.ok) {
        throw new Error("Failed to load workspace data.");
      }

      const [tasksJson, notesJson, statusJson] = await Promise.all([
        tasksRes.json(),
        notesRes.json(),
        statusRes.json(),
      ]);

      setTasks(tasksJson.tasks ?? []);
      setNotes(notesJson.notes ?? []);
      setStatus(statusJson);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Subtle auto-sync so changes made by Claude via MCP appear automatically.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchAll(false);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [fetchAll]);

  const today = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const open = tasks.filter((t) => !t.completed);
    const completed = tasks.filter((t) => t.completed);
    const overdue = open.filter((t) => t.dueDate && t.dueDate < today);
    return {
      open: open.length,
      completed: completed.length,
      overdue: overdue.length,
      notes: notes.length,
    };
  }, [tasks, notes, today]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (taskFilter === "open" && t.completed) return false;
      if (taskFilter === "completed" && !t.completed) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.description?.toLowerCase().includes(q) ?? false) ||
        t.tags.some((tag) => tag.includes(q))
      );
    });
  }, [tasks, taskFilter, search]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((tag) => tag.includes(q))
    );
  }, [notes, search]);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim() || savingTask) return;
    setSavingTask(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          description: newTaskDesc.trim() || undefined,
          priority: newTaskPriority,
          dueDate: newTaskDue || undefined,
          tags: parseTags(newTaskTags),
        }),
      });
      if (!res.ok) throw new Error("Could not create task.");
      setNewTaskTitle("");
      setNewTaskDesc("");
      setNewTaskPriority("medium");
      setNewTaskDue("");
      setNewTaskTags("");
      setShowTaskDetails(false);
      await fetchAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create task.");
    } finally {
      setSavingTask(false);
    }
  }

  async function handleToggleTask(task: Task) {
    const nextCompleted = !task.completed;
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted } : t))
    );
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: nextCompleted }),
    });
    if (!res.ok) {
      await fetchAll(false);
    }
  }

  async function handleDeleteTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
    if (!res.ok) {
      await fetchAll(false);
    }
  }

  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    if (!newNoteTitle.trim() || !newNoteContent.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newNoteTitle.trim(),
          content: newNoteContent.trim(),
          tags: parseTags(newNoteTags),
        }),
      });
      if (!res.ok) throw new Error("Could not create note.");
      setNewNoteTitle("");
      setNewNoteContent("");
      setNewNoteTags("");
      await fetchAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create note.");
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
    if (!res.ok) {
      await fetchAll(false);
    }
  }

  async function copyText(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  const mcpUrl = `${origin}${status?.mcpPath ?? "/api/mcp"}`;
  const claudeCodeCmd = status?.authEnabled
    ? `claude mcp add --transport http task-note-hub ${mcpUrl} --header "Authorization: Bearer YOUR_MCP_API_KEY"`
    : `claude mcp add --transport http task-note-hub ${mcpUrl}`;
  const claudeDesktopJson = JSON.stringify(
    {
      mcpServers: {
        "task-note-hub": {
          command: "npx",
          args: status?.authEnabled
            ? [
                "-y",
                "mcp-remote",
                mcpUrl,
                "--header",
                "Authorization: Bearer YOUR_MCP_API_KEY",
              ]
            : ["-y", "mcp-remote", mcpUrl],
        },
      },
    },
    null,
    2
  );

  const storageMeta = status ? STORAGE_LABELS[status.storageMode] : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                Task &amp; Note MCP Hub
              </h1>
              <p className="text-xs text-slate-500">
                Live dashboard synced with <code className="font-mono text-slate-700">/api/mcp</code>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {storageMeta && (
              <span
                className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex ${storageMeta.tone}`}
                title="Active storage backend"
              >
                <Database className="h-3.5 w-3.5" />
                {storageMeta.label}
              </span>
            )}
            <button
              onClick={() => fetchAll(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setShowMcpModal(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
            >
              <Sparkles className="h-4 w-4 text-indigo-300" />
              Connect Claude
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-rose-500 hover:text-rose-800"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Stats Row */}
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Open Tasks" value={stats.open} accent="text-slate-900" />
          <StatCard label="Completed" value={stats.completed} accent="text-emerald-600" />
          <StatCard
            label="Overdue"
            value={stats.overdue}
            accent={stats.overdue > 0 ? "text-rose-600" : "text-slate-900"}
          />
          <StatCard label="Notes" value={stats.notes} accent="text-indigo-600" />
        </section>

        {/* Controls Bar */}
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              onClick={() => setActiveTab("tasks")}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === "tasks"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ListTodo className="h-4 w-4" />
              Tasks
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs ${
                  activeTab === "tasks"
                    ? "bg-indigo-500 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {tasks.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("notes")}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                activeTab === "notes"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="h-4 w-4" />
              Notes
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs ${
                  activeTab === "notes"
                    ? "bg-indigo-500 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {notes.length}
              </span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${activeTab}...`}
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {/* Tasks View */}
        {activeTab === "tasks" ? (
          <div className="space-y-4">
            {/* Quick-Add Task Card */}
            <form
              onSubmit={handleCreateTask}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  onFocus={() => setShowTaskDetails(true)}
                  placeholder="Add a new task..."
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <button
                  type="submit"
                  disabled={!newTaskTitle.trim() || savingTask}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Add Task
                </button>
              </div>

              {showTaskDetails && (
                <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={newTaskDesc}
                    onChange={(e) => setNewTaskDesc(e.target.value)}
                    placeholder="Description (optional)"
                    className="sm:col-span-3 rounded-lg border border-slate-200 px-3 py-1.5 text-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as Priority)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="low">Low priority</option>
                    <option value="medium">Medium priority</option>
                    <option value="high">High priority</option>
                  </select>
                  <input
                    type="date"
                    value={newTaskDue}
                    onChange={(e) => setNewTaskDue(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newTaskTags}
                    onChange={(e) => setNewTaskTags(e.target.value)}
                    placeholder="Tags: work, mcp"
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}
            </form>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5">
              {(["all", "open", "completed"] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setTaskFilter(filter)}
                  className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                    taskFilter === filter
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            {/* Task List */}
            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading tasks...
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-sm font-medium text-slate-700">No tasks match your filter.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Add one above or ask Claude to call <code className="font-mono">create_task</code>.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {filteredTasks.map((task) => {
                  const isOverdue = !task.completed && task.dueDate && task.dueDate < today;
                  return (
                    <li
                      key={task.id}
                      className={`group flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-xs transition hover:border-slate-300 ${
                        task.completed ? "border-slate-200 opacity-75" : "border-slate-200"
                      }`}
                    >
                      <button
                        onClick={() => handleToggleTask(task)}
                        className="mt-0.5 shrink-0 text-slate-400 transition hover:text-indigo-600"
                        aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                      >
                        {task.completed ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-medium ${
                              task.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-900"
                            }`}
                          >
                            {task.title}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${PRIORITY_STYLES[task.priority]}`}
                          >
                            {task.priority}
                          </span>
                        </div>

                        {task.description && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-500">
                            {task.description}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          {task.dueDate && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 ${
                                isOverdue
                                  ? "bg-rose-50 font-medium text-rose-600"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              <Calendar className="h-3 w-3" />
                              {task.dueDate}
                              {isOverdue ? " (overdue)" : ""}
                            </span>
                          )}
                          {task.tags.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-indigo-700"
                            >
                              <Tag className="h-3 w-3" />
                              {tag}
                            </span>
                          ))}
                          <span className="font-mono text-[10px] text-slate-400">
                            {task.id}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleDeleteTask(task.id)}
                        className="rounded-lg p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Delete task"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          /* Notes View */
          <div className="space-y-4">
            <form
              onSubmit={handleCreateNote}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="sm:col-span-2 rounded-xl border border-slate-200 px-3.5 py-2 text-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <input
                  type="text"
                  value={newNoteTags}
                  onChange={(e) => setNewNoteTags(e.target.value)}
                  placeholder="Tags: ideas, guide"
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <textarea
                rows={3}
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                placeholder="Write a note..."
                className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2 text-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!newNoteTitle.trim() || !newNoteContent.trim() || savingNote}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  Save Note
                </button>
              </div>
            </form>

            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading notes...
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-sm font-medium text-slate-700">No notes found.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Save one above or ask Claude to call <code className="font-mono">create_note</code>.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredNotes.map((note) => (
                  <article
                    key={note.id}
                    className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{note.title}</h3>
                      <button
                        onClick={() => handleDeleteNote(note.id)}
                        className="rounded-lg p-1 text-slate-300 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Delete note"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-2 flex-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                      {note.content}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {note.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] text-indigo-700"
                          >
                            <Tag className="h-3 w-3" />
                            {tag}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">{note.id}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Connect Claude / MCP Modal */}
      {showMcpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setShowMcpModal(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Connect to Claude via MCP
                </h2>
                <p className="text-xs text-slate-500">
                  Remote Streamable HTTP server exposed at <code className="font-mono">/api/mcp</code>
                </p>
              </div>
              <button
                onClick={() => setShowMcpModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              {/* Status Badges */}
              <div className="flex flex-wrap gap-2">
                {storageMeta && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${storageMeta.tone}`}
                  >
                    <Database className="h-3.5 w-3.5" />
                    Storage: {storageMeta.label}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                    status?.authEnabled
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                  }`}
                >
                  {status?.authEnabled ? (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      Auth: Bearer Key Required
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5" />
                      Auth: Open (set MCP_API_KEY to lock)
                    </>
                  )}
                </span>
              </div>

              {/* Endpoint URL */}
              <CopyBlock
                id="endpoint"
                label="MCP Endpoint URL"
                value={mcpUrl}
                copied={copiedId === "endpoint"}
                onCopy={copyText}
              />

              {/* Claude Code */}
              <CopyBlock
                id="claude-code"
                label="Option 1: Claude Code CLI"
                value={claudeCodeCmd}
                copied={copiedId === "claude-code"}
                onCopy={copyText}
              />

              {/* Claude Desktop */}
              <CopyBlock
                id="claude-desktop"
                label="Option 2: Claude Desktop (claude_desktop_config.json)"
                value={claudeDesktopJson}
                copied={copiedId === "claude-desktop"}
                onCopy={copyText}
                multiline
              />

              {status?.authEnabled && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Replace <code className="font-mono font-semibold">YOUR_MCP_API_KEY</code> with
                    the value of your <code className="font-mono">MCP_API_KEY</code> environment
                    variable in Vercel.
                  </span>
                </div>
              )}

              {/* Registered Tools */}
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Registered MCP Tools ({status?.toolCount ?? 0})
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(status?.tools ?? []).map((tool) => (
                    <div
                      key={tool.name}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                    >
                      <code className="font-mono text-xs font-semibold text-indigo-700">
                        {tool.name}
                      </code>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                        {tool.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${accent}`}>{value}</p>
    </div>
  );
}

function CopyBlock({
  id,
  label,
  value,
  copied,
  onCopy,
  multiline = false,
}: {
  id: string;
  label: string;
  value: string;
  copied: boolean;
  onCopy: (id: string, value: string) => void;
  multiline?: boolean;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        <button
          onClick={() => onCopy(id, value)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre
        className={`overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-3 font-mono text-xs text-slate-100 ${
          multiline ? "leading-relaxed" : ""
        }`}
      >
        {value}
      </pre>
    </div>
  );
}
