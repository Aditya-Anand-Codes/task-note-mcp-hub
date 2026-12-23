import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createTask, listTasks } from "@/lib/store";
import type { Priority } from "@/lib/types";

const createTaskSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  description: z.string().max(2000).optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
    .optional()
    .or(z.literal("")),
  tags: z.array(z.string()).optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as "all" | "open" | "completed" | null;
  const priority = searchParams.get("priority") as Priority | null;
  const tag = searchParams.get("tag") ?? undefined;
  const search = searchParams.get("search") ?? undefined;

  const tasks = await listTasks({
    status: status ?? "all",
    priority: priority ?? undefined,
    tag,
    search,
  });

  return NextResponse.json({ tasks });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const task = await createTask({
      ...parsed.data,
      dueDate: parsed.data.dueDate || undefined,
    });
    return NextResponse.json({ task }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
}
