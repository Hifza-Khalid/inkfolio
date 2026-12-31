import "server-only";
import { cookies } from "next/headers";
import { getSession, type CloudHikeUser } from "@/lib/auth";

export async function currentUser(): Promise<CloudHikeUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("session")?.value;
  if (!token) return null;
  const session = await getSession(token);
  return session?.user ?? null;
}
