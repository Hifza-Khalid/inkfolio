"use client";

import { useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { UserMenu } from "./user-menu";
import { CreateNotebookDialog, type NotebookData } from "./create-notebook-dialog";
import { NotebookCard, type NotebookCardData } from "./notebook-card";
import { Search, Plus, BookOpen } from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

interface NotebookShelfProps {
  user: { name?: string | null; email: string };
  notebooks: NotebookCardData[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function firstNameOf(name: string | null | undefined): string {
  if (!name?.trim()) return "";
  return name.trim().split(/\s+/)[0];
}

// ─── App logo (stable sub-component) ─────────────────────────────────────────

function AppLogo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0">
      <div
        className="w-8 h-8 rounded-xl flex items-center justify-center shadow-lg"
        style={{ background: "linear-gradient(135deg,#38bdf8,#6366f1)", boxShadow: "0 4px 14px rgba(56,189,248,0.25)" }}
      >
        <BookOpen className="size-4 text-white" />
      </div>
      <span className="text-white font-bold text-base tracking-tight hidden sm:block">
        AI Notebook
      </span>
    </Link>
  );
}

// ─── Create card ─────────────────────────────────────────────────────────────

function CreateNotebookCard({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group relative flex flex-col items-center justify-center
                 aspect-[3/4] rounded-2xl border-2 border-dashed border-zinc-700
                 hover:border-sky-500 hover:bg-sky-500/5
                 transition-all duration-200 cursor-pointer"
    >
      <div
        className="w-12 h-12 rounded-full flex items-center justify-center mb-3 transition-colors"
        style={{ background: "#27272a" }}
      >
        <Plus className="size-6 text-zinc-500 group-hover:text-sky-400 transition-colors" />
      </div>
      <span className="text-sm font-medium text-zinc-500 group-hover:text-sky-400 transition-colors">
        New Notebook
      </span>
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function NotebookShelf({ user, notebooks: initialNotebooks }: NotebookShelfProps) {
  const [notebooks, setNotebooks] = useState<NotebookCardData[]>(initialNotebooks);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");

  const firstName = firstNameOf(user.name);

  const filtered = query.trim()
    ? notebooks.filter((n) => n.title.toLowerCase().includes(query.toLowerCase()))
    : notebooks;

  function handleCreated(raw: NotebookData) {
    const card: NotebookCardData = {
      id: raw.id,
      title: raw.title,
      coverUrl: raw.coverUrl,
      coverColor: raw.coverColor,
      updatedAt: raw.updatedAt,
    };
    setNotebooks((prev) => [card, ...prev]);
  }

  function handleRenamed(id: string, newTitle: string) {
    setNotebooks((prev) =>
      prev.map((n) => n.id === id ? { ...n, title: newTitle, updatedAt: new Date().toISOString() } : n)
    );
  }

  function handleDeleted(id: string) {
    setNotebooks((prev) => prev.filter((n) => n.id !== id));
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#09090b" }}>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ borderColor: "rgba(255,255,255,0.06)", background: "rgba(9,9,11,0.85)", backdropFilter: "blur(12px)" }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          <AppLogo />

          {/* Search */}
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

          {/* Right controls */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={() => setDialogOpen(true)}
              size="sm"
              className="h-8 gap-1.5 bg-sky-500 hover:bg-sky-400 text-white
                         font-semibold text-sm shadow-lg shadow-sky-500/20 hidden sm:flex"
            >
              <Plus className="size-3.5" />
              New Notebook
            </Button>
            <button
              onClick={() => setDialogOpen(true)}
              className="sm:hidden size-8 rounded-lg bg-sky-500 hover:bg-sky-400
                         flex items-center justify-center transition-colors"
            >
              <Plus className="size-4 text-white" />
            </button>
            <UserMenu name={user.name} email={user.email} />
          </div>
        </div>
      </header>

      {/* ── Main ───────────────────────────────────────────────────────── */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-10">

        {/* Greeting */}
        <div className="mb-10">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {firstName ? (
              <>Good to see you, <span style={{ color: "#38bdf8" }}>{firstName}</span> 👋</>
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

        {/* ── Empty state ─────────────────────────────────────────────── */}
        {notebooks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            {/* Illustrated shelf */}
            <div className="relative mb-8 select-none">
              <div
                className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-64 h-2.5 rounded-full"
                style={{ background: "#27272a", boxShadow: "0 4px 16px rgba(0,0,0,0.5)" }}
              />
              <div className="flex items-end gap-2 pb-3">
                {[
                  { h: 96,  w: 40, o: 0.07, r: -2 },
                  { h: 128, w: 36, o: 0.05, r:  1 },
                  { h: 80,  w: 44, o: 0.07, r: -1 },
                ].map((b, i) => (
                  <div key={i} style={{ height: b.h, width: b.w, opacity: b.o, transform: `rotate(${b.r}deg)`, borderRadius: 4, background: "white", transformOrigin: "bottom" }} />
                ))}

                {/* Glowing create book */}
                <button
                  onClick={() => setDialogOpen(true)}
                  className="group relative rounded-lg cursor-pointer mx-1"
                  style={{
                    height: 144, width: 56,
                    background: "linear-gradient(135deg,#0ea5e9,#6366f1)",
                    boxShadow: "0 0 32px rgba(56,189,248,0.35)",
                    transform: "rotate(-1deg)",
                    transition: "all 0.3s",
                    transformOrigin: "bottom",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.transform = "rotate(0deg) translateY(-8px)";
                    (e.currentTarget as HTMLElement).style.boxShadow = "0 0 48px rgba(56,189,248,0.55)";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.transform = "rotate(-1deg)";
                    (e.currentTarget as HTMLElement).style.boxShadow = "0 0 32px rgba(56,189,248,0.35)";
                  }}
                >
                  <div style={{ position:"absolute", left:0, top:0, bottom:0, width:10, background:"rgba(0,0,0,0.2)", borderTopLeftRadius:8, borderBottomLeftRadius:8 }} />
                  <div style={{ position:"absolute", inset:0, borderRadius:8, opacity:0.1, backgroundImage:"repeating-linear-gradient(0deg,transparent,transparent 10px,rgba(255,255,255,0.5) 10px,rgba(255,255,255,0.5) 11px)" }} />
                  <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center" }}>
                    <Plus style={{ width:24, height:24, color:"white", filter:"drop-shadow(0 2px 4px rgba(0,0,0,0.3))" }} />
                  </div>
                </button>

                {[
                  { h: 112, w: 36, o: 0.05, r:  2 },
                  { h: 80,  w: 40, o: 0.07, r: -1 },
                  { h: 96,  w: 32, o: 0.05, r:  1 },
                ].map((b, i) => (
                  <div key={i} style={{ height: b.h, width: b.w, opacity: b.o, transform: `rotate(${b.r}deg)`, borderRadius: 4, background: "white", transformOrigin: "bottom" }} />
                ))}
              </div>
            </div>

            <h2 className="text-xl font-semibold text-white mb-2">Your shelf is empty</h2>
            <p className="text-zinc-500 text-sm max-w-xs mb-8 leading-relaxed">
              Notebooks keep your notes, ideas, and AI conversations organised. Create your first one now.
            </p>

            <Button
              onClick={() => setDialogOpen(true)}
              className="gap-2 bg-sky-500 hover:bg-sky-400 text-white font-semibold px-6"
              style={{ boxShadow: "0 8px 24px rgba(14,165,233,0.25)" }}
            >
              <Plus className="size-4" />
              Create your first notebook
            </Button>

            <p className="mt-4 text-xs text-zinc-700">
              You can also press{" "}
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-zinc-400 font-mono text-[11px]">N</kbd>
              {" "}anywhere on this page
            </p>
          </div>
        )}

        {/* ── Populated shelf ─────────────────────────────────────────── */}
        {notebooks.length > 0 && (
          <>
            {filtered.length === 0 && query.trim() ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="text-4xl mb-4">🔍</div>
                <p className="text-zinc-400 font-medium">No notebooks match &ldquo;{query}&rdquo;</p>
                <button
                  onClick={() => setQuery("")}
                  className="mt-3 text-sm text-sky-400 hover:text-sky-300 underline underline-offset-4"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(148px,1fr))" }}>
                {!query.trim() && <CreateNotebookCard onClick={() => setDialogOpen(true)} />}
                {filtered.map((n) => (
                  <NotebookCard
                    key={n.id}
                    notebook={n}
                    onRenamed={handleRenamed}
                    onDeleted={handleDeleted}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* ── Dialog ─────────────────────────────────────────────────────── */}
      <CreateNotebookDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreated={handleCreated}
      />
    </div>
  );
}
