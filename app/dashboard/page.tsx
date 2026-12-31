import { redirect } from "next/navigation";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { notebooks } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { NotebookShelf } from "./notebook-shelf";
import type { NotebookCardData } from "./notebook-card";

export const metadata = {
  title: "My Notebooks – AI Notebook",
};

export default async function DashboardPage() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");

  const rows = await db
    .select()
    .from(notebooks)
    .where(eq(notebooks.userId, user.id))
    .orderBy(desc(notebooks.updatedAt));

  const cards: NotebookCardData[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    coverUrl: r.coverUrl,
    coverColor: r.coverColor,
    updatedAt: r.updatedAt.toISOString(),
  }));

  return (
    <NotebookShelf
      user={{ name: user.name, email: user.email }}
      notebooks={cards}
    />
  );
}
