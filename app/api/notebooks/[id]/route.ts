import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { notebooks } from "@/db/schema";
import { and, eq } from "drizzle-orm";

/** PATCH /api/notebooks/:id — rename */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json();
  const { title } = body as { title: string };

  if (!title?.trim()) {
    return NextResponse.json({ message: "Title is required." }, { status: 400 });
  }

  const [updated] = await db
    .update(notebooks)
    .set({ title: title.trim(), updatedAt: new Date() })
    .where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)))
    .returning();

  if (!updated) {
    return NextResponse.json({ message: "Notebook not found." }, { status: 404 });
  }

  return NextResponse.json(updated);
}

/** DELETE /api/notebooks/:id */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const [deleted] = await db
    .delete(notebooks)
    .where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)))
    .returning();

  if (!deleted) {
    return NextResponse.json({ message: "Notebook not found." }, { status: 404 });
  }

  return NextResponse.json({ deleted: true });
}
