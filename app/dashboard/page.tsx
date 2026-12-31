import { redirect } from "next/navigation";
import { currentUser } from "@/lib/current-user";
import { NotebookShelf } from "./notebook-shelf";

export const metadata = {
  title: "My Notebooks – AI Notebook",
};

export default async function DashboardPage() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");

  // No notebooks yet — real DB query will go here in the next step.
  return (
    <NotebookShelf
      user={{ name: user.name, email: user.email }}
      notebooks={[]}
    />
  );
}
