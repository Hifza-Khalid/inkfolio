import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { notebooks, pages, pageElements } from "@/db/schema";
import { and, eq, asc } from "drizzle-orm";
import { randomUUID } from "crypto";

type Params = { params: Promise<{ id: string; pageId: string }> };

async function assertOwnership(userId: string, notebookId: string) {
  const [nb] = await db
    .select({ id: notebooks.id })
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)));
  return nb ?? null;
}

/** PATCH /api/notebooks/:id/pages/:pageId — update template or content */
export async function PATCH(req: NextRequest, { params }: Params) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id: notebookId, pageId } = await params;
  if (!await assertOwnership(user.id, notebookId)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const { template, content } = body as { template?: string; content?: string };

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (template !== undefined) updates.template = template;
  if (content  !== undefined) updates.content  = content;

  const [updated] = await db
    .update(pages)
    .set(updates)
    .where(and(eq(pages.id, pageId), eq(pages.notebookId, notebookId)))
    .returning();

  if (!updated) return NextResponse.json({ message: "Page not found" }, { status: 404 });
  return NextResponse.json(updated);
}

/** DELETE /api/notebooks/:id/pages/:pageId */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id: notebookId, pageId } = await params;
  if (!await assertOwnership(user.id, notebookId)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  // Don't allow deleting the last page
  const allPages = await db.select().from(pages).where(eq(pages.notebookId, notebookId));
  if (allPages.length <= 1) {
    return NextResponse.json({ message: "Cannot delete the only page." }, { status: 400 });
  }

  const [deleted] = await db
    .delete(pages)
    .where(and(eq(pages.id, pageId), eq(pages.notebookId, notebookId)))
    .returning();

  if (!deleted) return NextResponse.json({ message: "Page not found" }, { status: 404 });

  // Re-number remaining pages
  const remaining = await db
    .select()
    .from(pages)
    .where(eq(pages.notebookId, notebookId))
    .orderBy(asc(pages.pageNumber));

  for (let i = 0; i < remaining.length; i++) {
    if (remaining[i].pageNumber !== i + 1) {
      await db.update(pages).set({ pageNumber: i + 1 }).where(eq(pages.id, remaining[i].id));
    }
  }

  return NextResponse.json({ deleted: true });
}

/** POST /api/notebooks/:id/pages/:pageId/duplicate */
// Handled inline here for convenience
export async function POST(req: NextRequest, { params }: Params) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id: notebookId, pageId } = await params;
  if (!await assertOwnership(user.id, notebookId)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const [source] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.id, pageId), eq(pages.notebookId, notebookId)));

  if (!source) return NextResponse.json({ message: "Page not found" }, { status: 404 });

  // Shift all pages after source
  const all = await db
    .select()
    .from(pages)
    .where(eq(pages.notebookId, notebookId))
    .orderBy(asc(pages.pageNumber));

  for (const p of all) {
    if (p.pageNumber > source.pageNumber) {
      await db.update(pages).set({ pageNumber: p.pageNumber + 1 }).where(eq(pages.id, p.id));
    }
  }

  const [dup] = await db
    .insert(pages)
    .values({
      id: randomUUID(),
      notebookId,
      pageNumber: source.pageNumber + 1,
      template: source.template,
      content: source.content ?? "",
    })
    .returning();

  // Copy the source page's elements onto the duplicate
  const srcEls = await db.select().from(pageElements).where(eq(pageElements.pageId, source.id));
  if (srcEls.length > 0) {
    await db.insert(pageElements).values(
      srcEls.map((e) => ({
        id: randomUUID(),
        pageId: dup.id,
        notebookId,
        kind: e.kind,
        x: e.x, y: e.y, width: e.width, height: e.height, zIndex: e.zIndex,
        props: { ...(e.props as Record<string, unknown>), pageId: dup.id },
      }))
    );
  }

  return NextResponse.json(dup, { status: 201 });
}
