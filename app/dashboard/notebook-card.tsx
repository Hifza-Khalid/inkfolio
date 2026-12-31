"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { MoreHorizontal, Pencil, Trash2, Check, X } from "lucide-react";

// ─── Cover palette (inline styles only — no dynamic Tailwind) ───────────────

const PALETTE_STYLES: Record<string, React.CSSProperties> = {
  "sky-indigo":    { background: "linear-gradient(135deg,#0ea5e9,#6366f1)" },
  "violet-purple": { background: "linear-gradient(135deg,#8b5cf6,#7c3aed)" },
  "rose-pink":     { background: "linear-gradient(135deg,#f43f5e,#ec4899)" },
  "amber-orange":  { background: "linear-gradient(135deg,#f59e0b,#ea580c)" },
  "emerald-teal":  { background: "linear-gradient(135deg,#10b981,#0d9488)" },
  "cyan-blue":     { background: "linear-gradient(135deg,#06b6d4,#3b82f6)" },
  "fuchsia-pink":  { background: "linear-gradient(135deg,#d946ef,#ec4899)" },
  "lime-green":    { background: "linear-gradient(135deg,#84cc16,#16a34a)" },
  "slate-dark":    { background: "linear-gradient(135deg,#334155,#0f172a)" },
  "warm-gold":     { background: "linear-gradient(135deg,#fbbf24,#b45309)" },
  "cherry":        { background: "linear-gradient(135deg,#be123c,#9f1239)" },
  "midnight":      { background: "linear-gradient(135deg,#1e1b4b,#312e81)" },
};

const FALLBACK_STYLE: React.CSSProperties = {
  background: "linear-gradient(135deg,#0ea5e9,#6366f1)",
};

function coverStyle(coverColor: string | null, coverUrl: string | null): React.CSSProperties {
  if (coverUrl) {
    return { backgroundImage: `url(${coverUrl})`, backgroundSize: "cover", backgroundPosition: "center" };
  }
  if (coverColor && PALETTE_STYLES[coverColor]) {
    return PALETTE_STYLES[coverColor];
  }
  // Deterministic fallback keyed by whatever string we got
  if (coverColor) {
    const keys = Object.keys(PALETTE_STYLES);
    let hash = 0;
    for (let i = 0; i < coverColor.length; i++) hash = (hash * 31 + coverColor.charCodeAt(i)) >>> 0;
    return PALETTE_STYLES[keys[hash % keys.length]];
  }
  return FALLBACK_STYLE;
}

function formatDate(d: Date) {
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface NotebookCardData {
  id: string;
  title: string;
  coverUrl: string | null;
  coverColor: string | null;
  updatedAt: string | Date;
}

interface Props {
  notebook: NotebookCardData;
  onRenamed: (id: string, newTitle: string) => void;
  onDeleted: (id: string) => void;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function NotebookCard({ notebook, onRenamed, onDeleted }: Props) {
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(notebook.title);
  const [renameLoading, setRenameLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const updatedAt = notebook.updatedAt instanceof Date
    ? notebook.updatedAt
    : new Date(notebook.updatedAt);

  function startRename() {
    setRenameValue(notebook.title);
    setRenaming(true);
    setTimeout(() => inputRef.current?.select(), 50);
  }

  async function commitRename() {
    if (!renameValue.trim() || renameValue.trim() === notebook.title) {
      setRenaming(false);
      return;
    }
    setRenameLoading(true);
    try {
      const res = await fetch(`/api/notebooks/${notebook.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: renameValue.trim() }),
      });
      if (res.ok) {
        onRenamed(notebook.id, renameValue.trim());
        setRenaming(false);
      }
    } finally {
      setRenameLoading(false);
    }
  }

  async function handleDelete() {
    if (!confirm(`Delete "${notebook.title}"? This cannot be undone.`)) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/notebooks/${notebook.id}`, { method: "DELETE" });
      if (res.ok) onDeleted(notebook.id);
    } finally {
      setDeleteLoading(false);
    }
  }

  const cs = coverStyle(notebook.coverColor, notebook.coverUrl);

  return (
    <div className={cn("group flex flex-col gap-2.5", deleteLoading && "opacity-50 pointer-events-none")}>
      {/* Cover */}
      <div className="relative aspect-[3/4] rounded-2xl overflow-hidden ring-1 ring-white/5 group-hover:ring-2 group-hover:ring-sky-500/30 transition-all duration-200">
        {/* Background */}
        <div className="absolute inset-0" style={cs} />

        {/* Ruled-line texture */}
        <div className="absolute inset-0 opacity-10" style={{
          backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 20px,rgba(255,255,255,0.4) 20px,rgba(255,255,255,0.4) 21px)",
        }} />

        {/* Spine */}
        <div className="absolute left-0 top-0 bottom-0 w-3" style={{ background: "rgba(0,0,0,0.2)" }} />

        {/* Notebook link (whole cover) */}
        <Link
          href={`/notebook/${notebook.id}`}
          className="absolute inset-0 flex flex-col justify-end p-4"
          tabIndex={renaming ? -1 : 0}
        >
          <p className="text-white font-semibold text-sm leading-snug line-clamp-3 drop-shadow-md">
            {notebook.title}
          </p>
        </Link>

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors pointer-events-none" />

        {/* 3-dot menu button — appears on hover */}
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <DropdownMenu>
            <DropdownMenuTrigger
              onClick={(e) => e.preventDefault()}
              className="size-7 rounded-lg bg-black/50 backdrop-blur-sm flex items-center
                         justify-center text-white hover:bg-black/70 transition-colors outline-none"
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="bottom"
              align="end"
              sideOffset={6}
              className="w-40 bg-zinc-900 border-zinc-800"
            >
              <DropdownMenuItem
                className="gap-2 text-zinc-300 focus:bg-zinc-800 focus:text-white cursor-pointer"
                onClick={(e) => { e.preventDefault(); startRename(); }}
              >
                <Pencil className="size-3.5 text-zinc-500" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-zinc-800" />
              <DropdownMenuItem
                className="gap-2 text-red-400 focus:bg-red-950/60 focus:text-red-300 cursor-pointer"
                onClick={(e) => { e.preventDefault(); handleDelete(); }}
              >
                <Trash2 className="size-3.5" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Title / rename input */}
      <div className="px-0.5">
        {renaming ? (
          <div className="flex items-center gap-1">
            <input
              ref={inputRef}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") setRenaming(false);
              }}
              disabled={renameLoading}
              className="flex-1 min-w-0 text-sm text-white bg-zinc-800 border border-sky-500/70
                         rounded-md px-2 py-0.5 outline-none focus:ring-1 focus:ring-sky-500/50"
              autoFocus
            />
            <button
              onClick={commitRename}
              disabled={renameLoading}
              className="size-6 rounded flex items-center justify-center text-sky-400 hover:bg-zinc-800 transition-colors"
            >
              <Check className="size-3.5" />
            </button>
            <button
              onClick={() => setRenaming(false)}
              className="size-6 rounded flex items-center justify-center text-zinc-500 hover:bg-zinc-800 transition-colors"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ) : (
          <p className="text-sm font-medium text-zinc-200 leading-tight truncate group-hover:text-white transition-colors">
            {notebook.title}
          </p>
        )}
        <p className="text-xs text-zinc-500 mt-0.5">{formatDate(updatedAt)}</p>
      </div>
    </div>
  );
}
