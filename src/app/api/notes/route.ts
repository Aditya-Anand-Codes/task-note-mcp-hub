import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createNote, listNotes } from "@/lib/store";

const createNoteSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  content: z.string().min(1, "Content is required").max(10000),
  tags: z.array(z.string()).optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tag = searchParams.get("tag") ?? undefined;
  const search = searchParams.get("search") ?? undefined;

  const notes = await listNotes({ tag, search });
  return NextResponse.json({ notes });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid note payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const note = await createNote(parsed.data);
    return NextResponse.json({ note }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
}
