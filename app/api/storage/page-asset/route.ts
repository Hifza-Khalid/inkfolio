import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/current-user";
import { getPresignedUploadUrl, getPresignedDownloadUrl } from "@/lib/s3";
import { randomUUID } from "crypto";
import { db } from "@/db";
import { notebooks, pages } from "@/db/schema";
import { and, eq } from "drizzle-orm";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
const MAX_IMAGE_MB = 20;
const MAX_FILE_MB  = 50;

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json() as {
      contentType: string;
      filename: string;
      notebookId: string;
      pageId: string;
      sizeMb?: number;
    };

    const { contentType, filename, notebookId, pageId, sizeMb = 0 } = body;
    if (!contentType || !notebookId || !pageId) {
      return NextResponse.json({ message: "contentType, notebookId and pageId are required" }, { status: 400 });
    }

    const isImage = IMAGE_TYPES.includes(contentType);
    const maxMb = isImage ? MAX_IMAGE_MB : MAX_FILE_MB;
    if (sizeMb > maxMb) {
      return NextResponse.json({ message: `File too large (max ${maxMb} MB)` }, { status: 400 });
    }

    const assetId = randomUUID();
    const rawExt = (filename ?? "").split(".").pop()?.toLowerCase() ?? "";
    const ext = /^[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : "bin";
    const key = `page-assets/${user.id}/${notebookId}/${pageId}/${assetId}.${ext}`;

    // Only the notebook owner may upload into it
    const [owned] = await db
      .select({ id: pages.id })
      .from(pages)
      .innerJoin(notebooks, eq(notebooks.id, pages.notebookId))
      .where(and(eq(pages.id, pageId), eq(pages.notebookId, notebookId), eq(notebooks.userId, user.id)));
    if (!owned) return NextResponse.json({ message: "Not found" }, { status: 404 });

    const uploadUrl  = await getPresignedUploadUrl(key, contentType);
    const downloadUrl = await getPresignedDownloadUrl(key);

    return NextResponse.json({ uploadUrl, downloadUrl, key, assetId, isImage });
    // NOTE: the client persists only `key`; fresh signed URLs are issued when elements are loaded.
  } catch (err) {
    console.error("[page-asset]", err);
    return NextResponse.json({ message: "Could not generate upload URL." }, { status: 500 });
  }
}
