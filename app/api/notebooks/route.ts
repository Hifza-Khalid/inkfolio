import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { notebooks } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { randomUUID } from "crypto";

/** GET /api/notebooks — list the signed-in user's notebooks */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const rows = await db
    .select()
    .from(notebooks)
    .where(eq(notebooks.userId, user.id))
    .orderBy(desc(notebooks.updatedAt));

  return NextResponse.json(rows);
}

/** POST /api/notebooks — create a notebook */
export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { title, coverUrl, coverColor, template } = body as {
      title: string;
      coverUrl?: string;
      coverColor?: string;
      template: string;
    };

    if (!title?.trim()) {
      return NextResponse.json({ message: "Title is required." }, { status: 400 });
    }

    const id = randomUUID();
    const [notebook] = await db
      .insert(notebooks)
      .values({
        id,
        userId: user.id,
        title: title.trim(),
        coverUrl: coverUrl ?? null,
        coverColor: coverColor ?? null,
        template: template ?? "blank",
      })
      .returning();

    return NextResponse.json(notebook, { status: 201 });
  } catch (err) {
    console.error("[notebooks POST]", err);
    return NextResponse.json({ message: "Could not create notebook." }, { status: 500 });
  }
}
