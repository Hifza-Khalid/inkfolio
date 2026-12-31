"use client";

import { useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { UserMenu } from "./user-menu";
import { Search, Plus, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface Notebook {
  id: string;
  title: string;
  updatedAt: Date;
  pageCount?: number;
}

interface NotebookShelfProps {
  user: { name?: string | null; email: string };
  notebooks: Notebook[];
}

// ---------------------------------------------------------------------------
// Notebook cover palette — deterministic from notebook ID
// ---------------------------------------------------------------------------
const COVER_PALETTES = [
  { from: "from-sky-500",    to: "to-indigo-600",  ring: "ring-sky-500/30"    },
  { from: "from-violet-500", to: "to-purple-700",  ring: "ring-violet-500/30" },
  { from: "from-rose-500",   to: "to-pink-700",    ring: "ring-rose-500/30"   },
  { from: "from-amber-400",  to: "to-orange-600",  ring: "ring-amber-400/30"  },
  { from: "from-emerald-400",to: "to-teal-600",    ring: "ring-emerald-400/30"},
  { from: "from-cyan-400",   to: "to-blue-600",    ring: "ring-cyan-400/30"   },
  { from: "from-fuchsia-500",to: "to-pink-600",    ring: "ring-fuchsia-500/30"},
  { from: "from-lime-400",   to: "to-green-600",   ring: "ring-lime-400/30"   },
];

function paletteFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return COVER_PALETTES[hash % COVER_PALETTES.length];
}

function formatDate(d: Date) {
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1)  return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7)  return `${days}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function firstNameOf(name: string | null | undefined): string {
  if (!name?.trim()) return "";
  return name.trim().split(/\s+/)[0];
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function AppLogo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0">
      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500
                      flex items-center justify-center shadow-lg shadow-sky-500/20">
        <BookOpen className="size-4 text-white" />
      </div>
      <span className="text-white font-bold text-base tracking-tight hidden sm:block">
        AI Notebook
      </span>
    </Link>
  );
}

function CreateNotebookCard({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group relative flex flex-col items-center justify-center
                 aspect-[3/4] rounded-2xl border-2 border-dashed border-zinc-700
                 hover:border-sky-500 hover:bg-sky-500/5
                 transition-all duration-200 cursor-pointer"
    >
      <div className="w-12 h-12 rounded-full bg-zinc-800 group-hover:bg-sky-500/20
                      flex items-center justify-center mb-3 transition-colors">
        <Plus className="size-6 text-zinc-500 group-hover:text-sky-400 transition-colors" />
      </div>
      <span className="text-sm font-medium text-zinc-500 group-hover:text-sky-400 transition-colors">
        New Notebook
      </span>
    </button>
  );
}

function NotebookCard({ notebook }: { notebook: Notebook }) {
  const palette = paletteFor(notebook.id);

  return (
    <Link
      href={`/notebook/${notebook.id}`}
      className="group flex flex-col gap-3 cursor-pointer"
    >
      {/* Cover */}
      <div
        className={cn(
          "relative aspect-[3/4] rounded-2xl overflow-hidden",
          "ring-1 ring-white/5",
          "group-hover:ring-2 transition-all duration-200",
          palette.ring
        )}
      >
        {/* Gradient background */}
        <div
          className={cn(
            "absolute inset-0 bg-gradient-to-br opacity-90",
            palette.from,
            palette.to
          )}
        />

        {/* Subtle texture lines */}
        <div className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 24px, rgba(255,255,255,0.4) 24px, rgba(255,255,255,0.4) 25px)",
          }}
        />

        {/* Spine accent */}
        <div className="absolute left-0 top-0 bottom-0 w-3 bg-black/20 backdrop-blur-[1px]" />

        {/* Title on cover */}
        <div className="absolute inset-0 flex flex-col justify-end p-4">
          <p className="text-white font-semibold text-sm leading-snug line-clamp-3 drop-shadow-md">
            {notebook.title}
          </p>
        </div>

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
      </div>

      {/* Meta below cover */}
      <div className="px-0.5">
        <p className="text-sm font-medium text-zinc-200 leading-tight truncate group-hover:text-white transition-colors">
          {notebook.title}
        </p>
        <div className="flex items-center justify-between mt-1">
          <span className="text-xs text-zinc-500">
            {formatDate(notebook.updatedAt)}
          </span>
          {notebook.pageCount !== undefined && (
            <span className="text-xs text-zinc-600">
              {notebook.pageCount} {notebook.pageCount === 1 ? "page" : "pages"}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Main exported component
// ---------------------------------------------------------------------------
export function NotebookShelf({ user, notebooks }: NotebookShelfProps) {
  const [query, setQuery] = useState("");

  const filtered = query.trim()
    ? notebooks.filter((n) =>
        n.title.toLowerCase().includes(query.toLowerCase())
      )
    : notebooks;

  const firstName = firstNameOf(user.name);

  function handleCreateNotebook() {
    // Placeholder — notebook creation logic comes in the next step
    console.log("Create notebook clicked");
  }

  return (
    <div className="min-h-screen bg-[#09090b] flex flex-col">
      {/* ------------------------------------------------------------------ */}
      {/* Header                                                              */}
      {/* ------------------------------------------------------------------ */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06]
                         bg-[#09090b]/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          {/* Left — logo */}
          <AppLogo />

          {/* Centre — search */}
          <div className="flex-1 max-w-sm mx-auto relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-500 pointer-events-none" />
            <Input
              type="search"
              placeholder="Search notebooks…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8 h-8 bg-zinc-900 border-zinc-800 text-zinc-200
                         placeholder:text-zinc-600 focus-visible:border-sky-500/70
                         focus-visible:ring-sky-500/20 text-sm rounded-lg w-full"
            />
          </div>

          {/* Right — create + avatar */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={handleCreateNotebook}
              size="sm"
              className="h-8 gap-1.5 bg-sky-500 hover:bg-sky-400 text-white
                         font-semibold text-sm shadow-lg shadow-sky-500/20
                         transition-colors hidden sm:flex"
            >
              <Plus className="size-3.5" />
              New Notebook
            </Button>

            {/* Mobile create icon */}
            <button
              onClick={handleCreateNotebook}
              className="sm:hidden size-8 rounded-lg bg-sky-500 hover:bg-sky-400
                         flex items-center justify-center transition-colors"
            >
              <Plus className="size-4 text-white" />
            </button>

            <UserMenu name={user.name} email={user.email} />
          </div>
        </div>
      </header>

      {/* ------------------------------------------------------------------ */}
      {/* Main                                                                */}
      {/* ------------------------------------------------------------------ */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-10">

        {/* Greeting */}
        <div className="mb-10">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {firstName ? (
              <>Good to see you, <span className="text-sky-400">{firstName}</span> 👋</>
            ) : (
              <>Your Notebooks</>
            )}
          </h1>
          <p className="text-zinc-500 mt-1.5 text-sm">
            {notebooks.length === 0
              ? "Your notebook shelf is empty — create one to get started."
              : `${notebooks.length} notebook${notebooks.length === 1 ? "" : "s"} · pick up where you left off`}
          </p>
        </div>

        {/* ── Empty state (no notebooks at all) ─────────────────────────── */}
        {notebooks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            {/* Illustrated shelf */}
            <div className="relative mb-8 select-none">
              {/* Shelf plank */}
              <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-64 h-2.5
                              rounded-full bg-zinc-800 shadow-[0_4px_16px_rgba(0,0,0,0.5)]" />
              {/* Ghost books */}
              <div className="flex items-end gap-2 pb-3">
                {[
                  { h: "h-24", w: "w-10", opacity: "opacity-[0.07]", rotate: "-rotate-2",  delay: "" },
                  { h: "h-32", w: "w-9",  opacity: "opacity-[0.05]", rotate: "rotate-1",   delay: "" },
                  { h: "h-20", w: "w-11", opacity: "opacity-[0.07]", rotate: "-rotate-1",  delay: "" },
                ].map((b, i) => (
                  <div
                    key={i}
                    className={`${b.h} ${b.w} ${b.opacity} ${b.rotate}
                                rounded-sm bg-white origin-bottom`}
                  />
                ))}

                {/* Centre glowing "+" book */}
                <button
                  onClick={handleCreateNotebook}
                  className="group relative h-36 w-14 rounded-lg origin-bottom
                             bg-gradient-to-br from-sky-500 to-indigo-600
                             shadow-[0_0_32px_rgba(56,189,248,0.35)]
                             hover:shadow-[0_0_48px_rgba(56,189,248,0.55)]
                             hover:-translate-y-2 transition-all duration-300
                             cursor-pointer -rotate-1 hover:rotate-0 mx-1"
                >
                  {/* Spine */}
                  <div className="absolute left-0 top-0 bottom-0 w-2.5 bg-black/20 rounded-l-lg" />
                  {/* Lines texture */}
                  <div className="absolute inset-0 rounded-lg opacity-10"
                    style={{
                      backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 10px, rgba(255,255,255,0.5) 10px, rgba(255,255,255,0.5) 11px)",
                    }}
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Plus className="size-6 text-white drop-shadow-md group-hover:scale-110 transition-transform" />
                  </div>
                </button>

                {[
                  { h: "h-28", w: "w-9",  opacity: "opacity-[0.05]", rotate: "rotate-2",   delay: "" },
                  { h: "h-20", w: "w-10", opacity: "opacity-[0.07]", rotate: "-rotate-1",  delay: "" },
                  { h: "h-24", w: "w-8",  opacity: "opacity-[0.05]", rotate: "rotate-1",   delay: "" },
                ].map((b, i) => (
                  <div
                    key={i}
                    className={`${b.h} ${b.w} ${b.opacity} ${b.rotate}
                                rounded-sm bg-white origin-bottom`}
                  />
                ))}
              </div>
            </div>

            {/* Text */}
            <h2 className="text-xl font-semibold text-white mb-2">
              Your shelf is empty
            </h2>
            <p className="text-zinc-500 text-sm max-w-xs mb-8 leading-relaxed">
              Notebooks keep your notes, ideas, and AI conversations
              organised in one place. Create your first one now.
            </p>

            {/* Primary CTA */}
            <Button
              onClick={handleCreateNotebook}
              className="gap-2 bg-sky-500 hover:bg-sky-400 text-white font-semibold
                         px-6 shadow-lg shadow-sky-500/25 transition-colors"
            >
              <Plus className="size-4" />
              Create your first notebook
            </Button>

            {/* Hint */}
            <p className="mt-4 text-xs text-zinc-700">
              You can also press{" "}
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700
                              text-zinc-400 font-mono text-[11px]">
                N
              </kbd>{" "}
              anywhere on this page
            </p>
          </div>
        )}

        {/* ── Populated shelf ───────────────────────────────────────────── */}
        {notebooks.length > 0 && (
          <>
            {/* Search returns no results */}
            {filtered.length === 0 && query.trim() ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="text-4xl mb-4">🔍</div>
                <p className="text-zinc-400 font-medium">
                  No notebooks match &ldquo;{query}&rdquo;
                </p>
                <button
                  onClick={() => setQuery("")}
                  className="mt-3 text-sm text-sky-400 hover:text-sky-300
                             underline underline-offset-4"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div
                className="grid gap-6"
                style={{
                  gridTemplateColumns: "repeat(auto-fill, minmax(148px, 1fr))",
                }}
              >
                {/* Create card — always first when not searching */}
                {!query.trim() && (
                  <CreateNotebookCard onClick={handleCreateNotebook} />
                )}

                {filtered.map((notebook) => (
                  <NotebookCard key={notebook.id} notebook={notebook} />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
