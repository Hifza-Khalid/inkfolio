import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/current-user";
import { getPresignedUploadUrl, notebookCoverKey } from "@/lib/s3";
import { randomUUID } from "crypto";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_SIZE_MB = 5;

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { contentType, notebookId } = body as {
      contentType: string;
      notebookId?: string;
    };

    if (!ALLOWED_TYPES.includes(contentType)) {
      return NextResponse.json(
        { message: "Only JPEG, PNG, WebP, and GIF images are allowed." },
        { status: 400 }
      );
    }

    const ext = contentType.split("/")[1];
    const id = notebookId ?? randomUUID();
    const key = notebookCoverKey(user.id, id, ext);
    const url = await getPresignedUploadUrl(key, contentType);

    return NextResponse.json({ url, key, notebookId: id });
  } catch (err) {
    console.error("[upload-url]", err);
    return NextResponse.json(
      { message: "Could not generate upload URL." },
      { status: 500 }
    );
  }
}
