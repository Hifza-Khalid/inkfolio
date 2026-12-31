import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token } = body as { token: string };

    if (!token) {
      return NextResponse.json({ message: "Token is required." }, { status: 400 });
    }

    const session = await getSession(token);
    if (!session) {
      return NextResponse.json({ message: "Invalid or expired token." }, { status: 401 });
    }

    const { user } = session;

    // Persist / update user in application database
    await db
      .insert(users)
      .values({ id: user.id, name: user.name ?? null, email: user.email })
      .onConflictDoUpdate({
        target: users.email,
        set: { name: user.name ?? null },
      });

    const response = NextResponse.json({ success: true });
    response.cookies.set("session", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  } catch (err) {
    console.error("[session] unexpected error:", err);
    return NextResponse.json(
      { message: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
