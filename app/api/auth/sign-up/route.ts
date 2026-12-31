import { NextRequest, NextResponse } from "next/server";
import { signUp, AuthError } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, password } = body as {
      name: string;
      email: string;
      password: string;
    };

    if (!name?.trim() || !email?.trim() || !password) {
      return NextResponse.json(
        { message: "Name, email, and password are required." },
        { status: 400 }
      );
    }

    const { user } = await signUp(name.trim(), email.trim(), password);

    // Persist user in application database
    await db
      .insert(users)
      .values({ id: user.id, name: user.name ?? null, email: user.email })
      .onConflictDoUpdate({
        target: users.email,
        set: { name: user.name ?? null },
      });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ message: err.message }, { status: err.status });
    }
    console.error("[sign-up] unexpected error:", err);
    return NextResponse.json(
      { message: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
