import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { notebooks, pages } from "@/db/schema";
import { and, eq, asc } from "drizzle-orm";
import { randomUUID } from "crypto";
import { WorkspaceShell } from "./workspace-shell";
import type { PageData } from "./page-canvas";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return { title: "Notebook" };

  const [notebook] = await db
    .select({ title: notebooks.title })
    .from(notebooks)
    .where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));

  return { title: notebook ? `${notebook.title} – AI Notebook` : "Notebook" };
}

export default async function NotebookWorkspacePage({ params }: Props) {
  const { id } = await params;

  const user = await currentUser();
  if (!user) redirect("/sign-in");

  const [notebook] = await db
    .select()
    .from(notebooks)
    .where(and(eq(notebooks.id, id), eq(notebooks.userId, user.id)));

  if (!notebook) notFound();

  // Fetch pages; seed the first one if the notebook is brand new
  let rows = await db
    .select()
    .from(pages)
    .where(eq(pages.notebookId, id))
    .orderBy(asc(pages.pageNumber));

  if (rows.length === 0) {
    const [seedPage] = await db
      .insert(pages)
      .values({
        id: randomUUID(),
        notebookId: id,
        pageNumber: 1,
        template: notebook.template,
        content: "",
      })
      .returning();
    rows = [seedPage];
  }

  const pageData: PageData[] = rows.map((r) => ({
    id: r.id,
    pageNumber: r.pageNumber,
    template: r.template,
    content: r.content ?? null,
  }));

  return (
    <WorkspaceShell
      notebookId={id}
      notebookTitle={notebook.title}
      initialPages={pageData}
    />
  );
}
