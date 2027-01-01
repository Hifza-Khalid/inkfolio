import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { notebooks, pages } from "@/db/schema";
import { and, eq, asc } from "drizzle-orm";
import { randomUUID } from "crypto";

type Params = { params: Promise<{ id: string }> };

/** GET /api/notebooks/:id/pages */
export async function GET(_req: NextRequest, { params }: Params) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id: notebookId } = await params;

  // Verify ownership
  const [notebook] = await db
    .select({ id: notebooks.id })
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, user.id)));

  if (!notebook) return NextResponse.json({ message: "Not found" }, { status: 404 });

  const rows = await db
    .select()
    .from(pages)
    .where(eq(pages.notebookId, notebookId))
    .orderBy(asc(pages.pageNumber));

  return NextResponse.json(rows);
}

/** POST /api/notebooks/:id/pages — add a new page */
export async function POST(req: NextRequest, { params }: Params) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id: notebookId } = await params;

  const [notebook] = await db
    .select({ id: notebooks.id })
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, user.id)));

  if (!notebook) return NextResponse.json({ message: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const { template = "blank", insertAfterPageNumber } = body as {
    template?: string;
    insertAfterPageNumber?: number;
  };

  // Count existing pages
  const existing = await db
    .select({ pageNumber: pages.pageNumber })
    .from(pages)
    .where(eq(pages.notebookId, notebookId))
    .orderBy(asc(pages.pageNumber));

  const insertAt = insertAfterPageNumber != null
    ? insertAfterPageNumber + 1
    : (existing.length > 0 ? existing[existing.length - 1].pageNumber + 1 : 1);

  // Shift pages after insertion point
  if (insertAfterPageNumber != null) {
    for (const p of existing) {
      if (p.pageNumber >= insertAt) {
        await db
          .update(pages)
          .set({ pageNumber: p.pageNumber + 1 })
          .where(and(eq(pages.notebookId, notebookId), eq(pages.pageNumber, p.pageNumber)));
      }
    }
  }

  const [newPage] = await db
    .insert(pages)
    .values({ id: randomUUID(), notebookId, pageNumber: insertAt, template })
    .returning();

  // Touch notebook updatedAt
  await db.update(notebooks).set({ updatedAt: new Date() }).where(eq(notebooks.id, notebookId));

  return NextResponse.json(newPage, { status: 201 });
}
