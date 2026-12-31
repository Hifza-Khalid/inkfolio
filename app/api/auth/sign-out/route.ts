import { NextRequest, NextResponse } from "next/server";
import { signOut } from "@/lib/auth";
import { cookies } from "next/headers";

export async function POST(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;

  if (token) {
    // Best-effort: invalidate server-side session. Ignore errors.
    try {
      await signOut(token);
    } catch {
      // proceed regardless
    }
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set("session", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
