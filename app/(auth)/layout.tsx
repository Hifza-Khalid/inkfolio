import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Notebook",
  description: "Sign in or create an account to start taking AI-powered notes.",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#09090b] flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-center pt-8 pb-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-sm font-bold text-white select-none">
            N
          </div>
          <span className="text-white text-lg font-bold tracking-tight">
            AI Notebook
          </span>
        </div>
      </header>

      {/* Centred card area */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        {children}
      </main>

      <footer className="pb-6 text-center text-xs text-zinc-600">
        © {new Date().getFullYear()} AI Notebook. All rights reserved.
      </footer>
    </div>
  );
}
