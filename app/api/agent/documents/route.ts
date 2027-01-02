import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { agentDocuments, notebooks } from "@/db/schema";
import { DocumentError, MAX_DOC_BYTES, extractPages } from "@/lib/agent/documents";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MAX_DOCS_PER_NOTEBOOK = 10;

async function ownsNotebook(userId: string, notebookId: string) {
  const [nb] = await db
    .select({ id: notebooks.id })
    .from(notebooks)
    .where(and(eq(notebooks.id, notebookId), eq(notebooks.userId, userId)));
  return !!nb;
}

const meta = {
  id: agentDocuments.id,
  name: agentDocuments.name,
  pageCount: agentDocuments.pageCount,
  charCount: agentDocuments.charCount,
};

/** GET /api/agent/documents?notebookId= : documents attached to a notebook */
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const notebookId = req.nextUrl.searchParams.get("notebookId") ?? "";
  if (!(await ownsNotebook(user.id, notebookId))) return NextResponse.json({ message: "Not found" }, { status: 404 });

  const rows = await db
    .select(meta)
    .from(agentDocuments)
    .where(and(eq(agentDocuments.notebookId, notebookId), eq(agentDocuments.userId, user.id)))
    .orderBy(desc(agentDocuments.createdAt));
  return NextResponse.json(rows);
}

/** POST multipart (file, notebookId): extract the text once and store it */
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const notebookId = String(form?.get("notebookId") ?? "");
  if (!(file instanceof File)) return NextResponse.json({ message: "No file uploaded." }, { status: 400 });
  if (!(await ownsNotebook(user.id, notebookId))) return NextResponse.json({ message: "Not found" }, { status: 404 });

  if (file.size > MAX_DOC_BYTES) {
    return NextResponse.json({ message: "File is too large. The limit is 5 MB." }, { status: 413 });
  }
  if (file.size === 0) return NextResponse.json({ message: "The file is empty." }, { status: 400 });

  const [{ n }] = await db
    .select({ n: count() })
    .from(agentDocuments)
    .where(and(eq(agentDocuments.notebookId, notebookId), eq(agentDocuments.userId, user.id)));
  if (n >= MAX_DOCS_PER_NOTEBOOK) {
    return NextResponse.json({ message: `A notebook can have up to ${MAX_DOCS_PER_NOTEBOOK} documents. Remove one first.` }, { status: 400 });
  }

  try {
    const name = file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 120) || "document";
    const { pages, mime } = await extractPages(name, Buffer.from(await file.arrayBuffer()));
    const [row] = await db
      .insert(agentDocuments)
      .values({
        id: randomUUID(),
        userId: user.id,
        notebookId,
        name,
        mime,
        pages,
        pageCount: pages.length,
        charCount: pages.reduce((s, p) => s + p.length, 0),
      })
      .returning(meta);
    return NextResponse.json(row, { status: 201 });
  } catch (err) {
    if (err instanceof DocumentError) return NextResponse.json({ message: err.message }, { status: 422 });
    console.error("[agent documents]", err);
    return NextResponse.json({ message: "Could not process this file." }, { status: 500 });
  }
}

/** DELETE /api/agent/documents?id= */
export async function DELETE(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id") ?? "";
  await db.delete(agentDocuments).where(and(eq(agentDocuments.id, id), eq(agentDocuments.userId, user.id)));
  return NextResponse.json({ deleted: true });
}
