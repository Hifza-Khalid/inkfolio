"use client";

import { useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft,
  PanelLeftOpen,
  PanelLeftClose,
  Cursor,
  TextCursor,
  StickyNote,
  ImagePlus,
  FilePlus,
  ZoomIn,
  ZoomOut,
  Expand,
  Share2,
  MoreHorizontal,
  Sparkles,
} from "@hugeicons/core-free-icons";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface WorkspaceHeaderProps {
  notebookTitle: string;
  notebookId: string;
  sidebarOpen: boolean;
  zoom: number;
  pageCount: number;
  onToggleSidebar: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onAddPage: () => void;
}

type ToolId = "cursor" | "ai-cursor" | "text" | "sticky" | "image" | "file";

interface ToolDef {
  id: ToolId;
  icon: Parameters<typeof HugeiconsIcon>[0]["icon"];
  label: string;
  shortcut?: string;
}

const TOOLS: ToolDef[] = [
  { id: "cursor",    icon: Cursor,     label: "Cursor",       shortcut: "V" },
  { id: "ai-cursor", icon: Sparkles,   label: "AI Cursor",    shortcut: "A" },
  { id: "text",      icon: TextCursor, label: "Text",         shortcut: "T" },
  { id: "sticky",    icon: StickyNote, label: "Sticky Note",  shortcut: "S" },
  { id: "image",     icon: ImagePlus,  label: "Image",        shortcut: "I" },
  { id: "file",      icon: FilePlus,   label: "File",         shortcut: "F" },
];

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.0;

export function WorkspaceHeader({
  notebookTitle,
  notebookId,
  sidebarOpen,
  zoom,
  pageCount,
  onToggleSidebar,
  onZoomIn,
  onZoomOut,
  onAddPage,
}: WorkspaceHeaderProps) {
  const [activeTool, setActiveTool] = useState<ToolId>("cursor");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(notebookTitle);

  async function commitTitle() {
    setEditingTitle(false);
    if (!titleValue.trim() || titleValue.trim() === notebookTitle) {
      setTitleValue(notebookTitle);
      return;
    }
    await fetch(`/api/notebooks/${notebookId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: titleValue.trim() }),
    });
  }

  const zoomPct = Math.round(zoom * 100);

  return (
    <header
      className="shrink-0 flex items-center h-12 px-3 gap-2 z-20"
      style={{
        background: "rgba(13,13,15,0.97)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        backdropFilter: "blur(12px)",
      }}
    >
      {/* ── LEFT ZONE ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Back to dashboard */}
        <Link
          href="/dashboard"
          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors"
          title="Back to notebooks"
        >
          <HugeiconsIcon icon={ArrowLeft} size={17} strokeWidth={1.8} color="#71717a" />
        </Link>

        {/* Sidebar toggle */}
        <button
          onClick={onToggleSidebar}
          title={sidebarOpen ? "Close sidebar" : "Open sidebar"}
          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors"
        >
          <HugeiconsIcon
            icon={sidebarOpen ? PanelLeftClose : PanelLeftOpen}
            size={17}
            strokeWidth={1.8}
            color={sidebarOpen ? "#38bdf8" : "#71717a"}
          />
        </button>

        {/* Divider */}
        <div className="w-px h-5 mx-0.5" style={{ background: "rgba(255,255,255,0.08)" }} />

        {/* Notebook title */}
        {editingTitle ? (
          <input
            autoFocus
            value={titleValue}
            onChange={(e) => setTitleValue(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitTitle();
              if (e.key === "Escape") { setTitleValue(notebookTitle); setEditingTitle(false); }
            }}
            className="bg-transparent border-0 outline-none text-sm font-semibold text-white w-48
                       border-b border-sky-500/60 pb-px"
            style={{ fontFamily: "system-ui, sans-serif" }}
          />
        ) : (
          <button
            onDoubleClick={() => setEditingTitle(true)}
            title="Double-click to rename"
            className="text-sm font-semibold text-white/90 hover:text-white transition-colors max-w-[180px] truncate"
            style={{ fontFamily: "system-ui, sans-serif" }}
          >
            {titleValue}
          </button>
        )}
      </div>

      {/* ── CENTRE ZONE — tools ────────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center">
        <div
          className="flex items-center gap-0.5 rounded-xl p-1"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          {TOOLS.map((tool) => (
            <ToolButton
              key={tool.id}
              tool={tool}
              active={activeTool === tool.id}
              onClick={() => setActiveTool(tool.id)}
            />
          ))}
        </div>
      </div>

      {/* ── RIGHT ZONE ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Zoom controls */}
        <button
          onClick={onZoomOut}
          disabled={zoom <= MIN_ZOOM}
          title="Zoom out"
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <HugeiconsIcon icon={ZoomOut} size={15} strokeWidth={1.8} color="#71717a" />
        </button>

        {/* Zoom label */}
        <span
          className="text-xs font-medium tabular-nums select-none"
          style={{ color: "#52525b", minWidth: 36, textAlign: "center", fontFamily: "system-ui" }}
        >
          {zoomPct}%
        </span>

        <button
          onClick={onZoomIn}
          disabled={zoom >= MAX_ZOOM}
          title="Zoom in"
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <HugeiconsIcon icon={ZoomIn} size={15} strokeWidth={1.8} color="#71717a" />
        </button>

        <div className="w-px h-5 mx-0.5" style={{ background: "rgba(255,255,255,0.08)" }} />

        {/* Add page */}
        <button
          onClick={onAddPage}
          title={`Add page (${pageCount} total)`}
          className="flex items-center gap-1.5 h-7 px-2.5 rounded-lg hover:bg-white/8 transition-colors"
        >
          <HugeiconsIcon icon={Expand} size={14} strokeWidth={1.8} color="#71717a" />
          <span className="text-xs" style={{ color: "#52525b", fontFamily: "system-ui" }}>
            {pageCount}p
          </span>
        </button>

        <div className="w-px h-5 mx-0.5" style={{ background: "rgba(255,255,255,0.08)" }} />

        {/* Share */}
        <button
          title="Share"
          className="flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors hover:bg-sky-500/10 hover:text-sky-400"
          style={{ color: "#71717a", fontFamily: "system-ui" }}
        >
          <HugeiconsIcon icon={Share2} size={14} strokeWidth={1.8} color="currentColor" />
          Share
        </button>

        {/* More options */}
        <DropdownMenu>
          <DropdownMenuTrigger className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors outline-none">
            <HugeiconsIcon icon={MoreHorizontal} size={15} strokeWidth={1.8} color="#71717a" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="bottom"
            align="end"
            sideOffset={8}
            className="w-48 bg-zinc-900 border-zinc-800"
          >
            <DropdownMenuItem className="gap-2 text-zinc-300 focus:bg-zinc-800 text-xs cursor-pointer">
              Export as PDF
            </DropdownMenuItem>
            <DropdownMenuItem className="gap-2 text-zinc-300 focus:bg-zinc-800 text-xs cursor-pointer">
              Export as PNG
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-zinc-800" />
            <DropdownMenuItem className="gap-2 text-zinc-300 focus:bg-zinc-800 text-xs cursor-pointer">
              Notebook settings
            </DropdownMenuItem>
            <DropdownMenuItem className="gap-2 text-zinc-300 focus:bg-zinc-800 text-xs cursor-pointer">
              Keyboard shortcuts
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function ToolButton({
  tool,
  active,
  onClick,
}: {
  tool: ToolDef;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      key={tool.id}
      onClick={onClick}
      title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ""}`}
      className={cn(
        "relative w-8 h-7 rounded-lg flex items-center justify-center transition-all",
        active
          ? "bg-sky-500/20 text-sky-400"
          : "hover:bg-white/8 text-zinc-500 hover:text-zinc-300"
      )}
    >
      <HugeiconsIcon
        icon={tool.icon}
        size={15}
        strokeWidth={active ? 2 : 1.6}
        color={active ? "#38bdf8" : "currentColor"}
      />
      {/* AI badge */}
      {tool.id === "ai-cursor" && (
        <span
          className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full flex items-center justify-center"
          style={{ background: "linear-gradient(135deg,#8b5cf6,#38bdf8)", fontSize: 6, color: "white", fontWeight: 700 }}
        >
          ✦
        </span>
      )}
    </button>
  );
}
