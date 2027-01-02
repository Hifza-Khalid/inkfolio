import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { notebooks, pages, pageElements } from "@/db/schema";
import { and, eq, asc, notInArray } from "drizzle-orm";
import { getPresignedDownloadUrl } from "@/lib/s3";

type Params = { params: Promise<{ id: string; pageId: string }> };

const KINDS = new Set([
  "sticky", "stroke", "shape", "image", "file", "text",
  "insert-table", "insert-link", "insert-code", "insert-equation",
  "insert-list", "insert-olist", "insert-checklist",
]);

async function assertPage(userId: string, notebookId: string, pageId: string) {
  const [row] = await db
    .select({ id: pages.id })
    .from(pages)
    .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
    .where(and(eq(pages.id, pageId), eq(pages.notebookId, notebookId), eq(notebooks.userId, userId)));
  return !!row;
}

const int = (n: unknown, fallback = 0) =>
  typeof n === "number" && Number.isFinite(n) ? Math.round(n) : fallback;

/** GET — list elements; S3-backed ones get a fresh signed URL so they survive reloads. */
export async function GET(_req: NextRequest, { params }: Params) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id: notebookId, pageId } = await params;
  if (!(await assertPage(user.id, notebookId, pageId))) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const rows = await db
    .select()
    .from(pageElements)
    .where(and(eq(pageElements.pageId, pageId), eq(pageElements.notebookId, notebookId)))
    .orderBy(asc(pageElements.zIndex));

  const out = await Promise.all(
    rows.map(async (r) => {
      const props = (r.props ?? {}) as Record<string, unknown>;
      const key = props.key;
      if ((r.kind === "image" || r.kind === "file") && typeof key === "string") {
        try {
          const url = await getPresignedDownloadUrl(key);
          return { ...r, props: r.kind === "image" ? { ...props, src: url } : { ...props, downloadUrl: url } };
        } catch {
          return r;
        }
      }
      return r;
    })
  );

  return NextResponse.json(out);
}

/**
 * PATCH — autosave. The body is the full element list for the page:
 * rows are upserted and rows missing from the list are deleted.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const { id: notebookId, pageId } = await params;
  if (!(await assertPage(user.id, notebookId, pageId))) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as {
    /** ids of every element on the page; rows not listed here are deleted */
    ids?: string[];
    elements?: Array<{
      id: string; kind: string; x: number; y: number;
      width: number; height: number; zIndex: number;
      props: Record<string, unknown>;
    }>;
  } | null;

  if (!body || !Array.isArray(body.elements)) {
    return NextResponse.json({ message: "elements array required" }, { status: 400 });
  }

  const keyPrefix = `page-assets/${user.id}/`;
  const MAX_PROPS_BYTES = 1_000_000;
  const valid = body.elements.filter(
    (e) =>
      typeof e.id === "string" && e.id.length > 0 && KINDS.has(e.kind) &&
      JSON.stringify(e.props ?? {}).length <= MAX_PROPS_BYTES
  );
  // Without `ids` the body is the full list (older clients)
  const keepIds = Array.isArray(body.ids)
    ? body.ids.filter((i): i is string => typeof i === "string")
    : valid.map((e) => e.id);

  const now = new Date();
  await db.transaction(async (tx) => {
    for (const el of valid) {
      const props = { ...(el.props ?? {}) };
      // Signed URLs expire; only the key is persisted, and only for the user's own objects.
      delete props.src;
      delete props.downloadUrl;
      if (props.key !== undefined && !(typeof props.key === "string" && props.key.startsWith(keyPrefix))) {
        delete props.key;
      }

      const values = {
        kind: el.kind,
        x: int(el.x),
        y: int(el.y),
        width: Math.max(1, int(el.width, 100)),
        height: Math.max(1, int(el.height, 100)),
        zIndex: int(el.zIndex),
        props,
        updatedAt: now,
      };
      await tx
        .insert(pageElements)
        .values({ id: el.id, pageId, notebookId, ...values })
        .onConflictDoUpdate({
          target: pageElements.id,
          // pageId in the WHERE keeps one user from overwriting another page's row by id
          set: values,
          setWhere: eq(pageElements.pageId, pageId),
        });
    }

    const ids = keepIds;
    await tx
      .delete(pageElements)
      .where(
        ids.length > 0
          ? and(eq(pageElements.pageId, pageId), notInArray(pageElements.id, ids))
          : eq(pageElements.pageId, pageId)
      );
  });

  return NextResponse.json({ saved: valid.length });
}
