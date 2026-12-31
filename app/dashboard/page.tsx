import { redirect } from "next/navigation";
import { currentUser } from "@/lib/current-user";

export default async function DashboardPage() {
  const user = await currentUser();

  if (!user) {
    redirect("/sign-in");
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-white">
      {/* Top bar */}
      <header className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-xs font-bold text-white select-none">
            N
          </div>
          <span className="text-white font-semibold tracking-tight">AI Notebook</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-medium text-white leading-none">
              {user.name ?? "User"}
            </p>
            <p className="text-xs text-zinc-500 mt-0.5">{user.email}</p>
          </div>

          <form action="/api/auth/sign-out" method="POST">
            <button
              type="submit"
              className="text-sm text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 rounded-md px-3 py-1.5 transition-colors"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-4xl mx-auto px-6 py-16 text-center">
        <div className="mb-6 text-5xl">📒</div>
        <h1 className="text-3xl font-bold mb-3">
          Welcome back{user.name ? `, ${user.name.split(" ")[0]}` : ""}!
        </h1>
        <p className="text-zinc-400 mb-10 max-w-md mx-auto">
          Your AI-powered notebook is ready. Create notebooks, take notes, and let
          AI help you think.
        </p>

        <div className="inline-flex items-center gap-2 bg-zinc-800 border border-zinc-700 rounded-xl px-5 py-3 text-sm text-zinc-400">
          <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
          Notebooks coming soon — authentication is live ✓
        </div>
      </main>
    </div>
  );
}
