"use client";

import { useRef, useState } from "react";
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
  Hand,
  Lasso,
  Shapes as ShapeIcon,
  Circle,
  MoveLeft,
  MoveRight,
  Undo2,
  Redo2,
  Add as Add01,
} from "@hugeicons/core-free-icons";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useCanvas, type ToolId, type CanvasElement } from "./canvas-store";
import { InsertMenu } from "./insert-menu";

interface WorkspaceHeaderProps {
  notebookTitle: string;
  notebookId: string;
  sidebarOpen: boolean;
  zoom: number;
  pageCount: number;
  activePageId: string;
  onToggleSidebar: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onAddPage: () => void;
  agentOpen: boolean;
  onToggleAgent: () => void;
}

interface ToolDef {
  id: ToolId;
  icon: Parameters<typeof HugeiconsIcon>[0]["icon"];
  label: string;
  shortcut?: string;
  group?: string;
}

// Sticky note color sub-options
const STICKY_COLORS = ["yellow", "pink", "blue", "green", "purple", "orange"] as const;
const STICKY_COLOR_HEX: Record<string, string> = {
  yellow: "#fef9c3", pink: "#fce7f3", blue: "#dbeafe",
  green: "#dcfce7", purple: "#ede9fe", orange: "#ffedd5",
};

// Shape sub-options
const SHAPE_OPTIONS: { id: ToolId; label: string; icon: ToolDef["icon"] }[] = [
  { id: "shape-rect",    label: "Rectangle", icon: ShapeIcon },
  { id: "shape-ellipse", label: "Ellipse",   icon: Circle },
  { id: "shape-line",    label: "Line",      icon: MoveRight },
  { id: "shape-arrow",   label: "Arrow",     icon: MoveLeft },
];

const MAIN_TOOLS: ToolDef[] = [
  { id: "select",      icon: Cursor,      label: "Select",     shortcut: "V" },
  { id: "hand",        icon: Hand,        label: "Pan",        shortcut: "hold Space" },
  { id: "lasso",       icon: Lasso,       label: "Lasso",      shortcut: "L" },
  { id: "text",        icon: TextCursor,  label: "Text",       shortcut: "T" },
  { id: "sticky",      icon: StickyNote,  label: "Sticky Note",shortcut: "N" },
  { id: "shape-rect",  icon: ShapeIcon,    label: "Shape",      shortcut: "S" },
  { id: "image",       icon: ImagePlus,   label: "Upload image" },
  { id: "file",        icon: FilePlus,    label: "Upload file" },
];

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.0;

export function WorkspaceHeader({
  notebookTitle,
  notebookId,
  sidebarOpen,
  zoom,
  pageCount,
  activePageId,
  onToggleSidebar,
  onZoomIn,
  onZoomOut,
  onAddPage,
  agentOpen,
  onToggleAgent,
}: WorkspaceHeaderProps) {
  const {
    activeTool, setActiveTool,
    stickyColor, setStickyColor,
    addElement,
    canUndo, canRedo, undo, redo,
    saveStatus,
  } = useCanvas();

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(notebookTitle);
  const [showInsertMenu, setShowInsertMenu] = useState(false);
  const [showStickyPicker, setShowStickyPicker] = useState(false);
  const [showShapePicker, setShowShapePicker] = useState(false);
  const insertAnchorRef = useRef<HTMLButtonElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  // ── Tool key shortcuts ─────────────────────────────────────────────────────
  // (handled in page-canvas for undo/redo; tool shortcuts are global)
  // We register them here so they work even when no page sheet is focused.
  // (omitted to avoid double-registration — handled in page-canvas.tsx)

  const zoomPct = Math.round(zoom * 100);

  // ── Upload image to S3 and place on canvas ─────────────────────────────────
  async function handleFileChosen(file: File) {
    if (!activePageId) return;
    try {
      const res = await fetch("/api/storage/page-asset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contentType: file.type || "application/octet-stream",
          filename: file.name,
          notebookId,
          pageId: activePageId,
          sizeMb: file.size / 1_048_576,
        }),
      });
      if (!res.ok) { alert("Upload auth failed"); return; }
      const { uploadUrl, downloadUrl, key, isImage: isImg } = await res.json() as {
        uploadUrl: string; downloadUrl: string; key: string; isImage: boolean;
      };

      // PUT directly to S3
      const put = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!put.ok) { alert("Upload to storage failed"); return; }

      let imgW = 300, imgH = 200;
      if (isImg) {
        try {
          const bmp = await createImageBitmap(file);
          imgW = Math.min(320, bmp.width);
          imgH = Math.max(40, Math.round(imgW * (bmp.height / bmp.width)));
          bmp.close();
        } catch { /* keep defaults (e.g. SVG) */ }
      }

      const el: CanvasElement = isImg
        ? {
            id: crypto.randomUUID(),
            kind: "image",
            x: 100, y: 100, width: imgW, height: imgH, zIndex: 0,
            props: { pageId: activePageId, key, src: downloadUrl, alt: file.name },
          }
        : {
            id: crypto.randomUUID(),
            kind: "file",
            x: 100, y: 100, width: 280, height: 80, zIndex: 0,
            props: { pageId: activePageId, key, filename: file.name, downloadUrl, sizeMb: file.size / 1_048_576 },
          };

      addElement(activePageId, el);
    } catch (err) {
      console.error("Upload failed", err);
      alert("Upload failed");
    }
  }

  function onImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void handleFileChosen(file);
    e.target.value = "";
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void handleFileChosen(file);
    e.target.value = "";
  }

  // ── Handle tool click with sub-pickers ────────────────────────────────────
  function handleToolClick(toolId: ToolId) {
    if (toolId === "sticky") {
      setShowStickyPicker((v) => !v);
      setShowShapePicker(false);
      setShowInsertMenu(false);
      setActiveTool("sticky");
      return;
    }
    if (toolId === "shape-rect") {
      setShowShapePicker((v) => !v);
      setShowStickyPicker(false);
      setShowInsertMenu(false);
      return;
    }
    if (toolId === "image") {
      setActiveTool("image");
      imageInputRef.current?.click();
      return;
    }
    if (toolId === "file") {
      setActiveTool("file");
      fileInputRef.current?.click();
      return;
    }
    setActiveTool(toolId);
    setShowStickyPicker(false);
    setShowShapePicker(false);
    setShowInsertMenu(false);
  }

  function chooseStickyColor(color: string) {
    setStickyColor(color);
    setActiveTool("sticky");
    setShowStickyPicker(false);
  }

  function placeShape(shapeId: ToolId) {
    setActiveTool(shapeId);
    setShowShapePicker(false);
    // The actual shape placement happens when the user draws on the canvas.
    // For now we just activate the tool.
  }

  const isShapeActive = (activeTool as string).startsWith("shape-");

  return (
    <>
      {/* Hidden file inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={onImageChange}
      />
      <input
        ref={fileInputRef}
        type="file"
        style={{ display: "none" }}
        onChange={onFileChange}
      />

      <header
        className="shrink-0 flex items-center h-12 px-3 gap-2 z-20"
        style={{
          background: "rgba(13,13,15,0.97)",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
          backdropFilter: "blur(12px)",
        }}
      >
        {/* ── LEFT ZONE ────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/dashboard"
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors"
            title="Back to notebooks"
          >
            <HugeiconsIcon icon={ArrowLeft} size={17} strokeWidth={1.8} color="#71717a" />
          </Link>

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

          <div className="w-px h-5 mx-0.5" style={{ background: "rgba(255,255,255,0.08)" }} />

          {editingTitle ? (
            <input
              autoFocus
              value={titleValue}
              onChange={(e) => setTitleValue(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") void commitTitle();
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

        {/* ── CENTRE ZONE — tools ──────────────────────────────────────────── */}
        <div className="flex-1 flex items-center justify-center gap-1.5">
          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => undo(activePageId)}
              disabled={!canUndo(activePageId)}
              title="Undo (⌘Z)"
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors disabled:opacity-25 disabled:cursor-not-allowed"
            >
              <HugeiconsIcon icon={Undo2} size={14} strokeWidth={1.8} color="#71717a" />
            </button>
            <button
              onClick={() => redo(activePageId)}
              disabled={!canRedo(activePageId)}
              title="Redo (⇧⌘Z)"
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors disabled:opacity-25 disabled:cursor-not-allowed"
            >
              <HugeiconsIcon icon={Redo2} size={14} strokeWidth={1.8} color="#71717a" />
            </button>
          </div>

          <div className="w-px h-5" style={{ background: "rgba(255,255,255,0.08)" }} />

          {/* Tool buttons */}
          <div
            className="flex items-center gap-0.5 rounded-xl p-1 relative"
            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.07)" }}
          >
            {MAIN_TOOLS.map((tool) => {
              const isShape = tool.id === "shape-rect";
              const isActive =
                activeTool === tool.id ||
                (isShape && isShapeActive);
              return (
                <ToolButton
                  key={tool.id}
                  tool={tool}
                  active={isActive}
                  onClick={() => handleToolClick(tool.id)}
                />
              );
            })}

            {/* Sticky color picker */}
            {showStickyPicker && (
              <div
                className="absolute top-full left-0 mt-2 flex gap-2 rounded-xl p-2"
                style={{
                  background: "rgba(15,23,42,0.97)",
                  backdropFilter: "blur(16px)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  zIndex: 100,
                  boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
                }}
              >
                {STICKY_COLORS.map((c) => (
                  <button
                    key={c}
                    title={c}
                    onClick={() => chooseStickyColor(c)}
                    className={cn(
                      "w-6 h-6 rounded-full border-2 hover:scale-110 transition-transform",
                      stickyColor === c ? "border-sky-400" : "border-white/20"
                    )}
                    style={{ background: STICKY_COLOR_HEX[c] }}
                  />
                ))}
              </div>
            )}

            {/* Shape picker */}
            {showShapePicker && (
              <div
                className="absolute top-full left-0 mt-2 flex gap-1 rounded-xl p-2"
                style={{
                  background: "rgba(15,23,42,0.97)",
                  backdropFilter: "blur(16px)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  zIndex: 100,
                  boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
                }}
              >
                {SHAPE_OPTIONS.map((s) => (
                  <button
                    key={s.id}
                    title={s.label}
                    onClick={() => placeShape(s.id)}
                    className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center transition-all",
                      activeTool === s.id
                        ? "bg-sky-500/20 text-sky-400"
                        : "hover:bg-white/8 text-zinc-500"
                    )}
                  >
                    <HugeiconsIcon
                      icon={s.icon}
                      size={15}
                      strokeWidth={activeTool === s.id ? 2 : 1.6}
                      color={activeTool === s.id ? "#38bdf8" : "#71717a"}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Insert (+) button */}
          <div className="relative">
            <button
              ref={insertAnchorRef}
              onClick={() => {
                setShowInsertMenu((v) => !v);
                setShowStickyPicker(false);
                setShowShapePicker(false);
              }}
              title="Insert element (+)"
              className={cn(
                "flex items-center gap-1.5 h-8 px-2.5 rounded-xl transition-colors text-xs font-medium",
                showInsertMenu
                  ? "bg-sky-500/20 text-sky-400"
                  : "hover:bg-white/8 text-zinc-500 hover:text-zinc-300"
              )}
              style={{
                border: "1px solid rgba(255,255,255,0.07)",
                background: showInsertMenu ? undefined : "rgba(255,255,255,0.05)",
                fontFamily: "system-ui",
              }}
            >
              <HugeiconsIcon
                icon={Add01}
                size={14}
                strokeWidth={2}
                color={showInsertMenu ? "#38bdf8" : "#71717a"}
              />
              <span style={{ color: showInsertMenu ? "#38bdf8" : "#71717a" }}>Insert</span>
            </button>

            {showInsertMenu && (
              <div className="absolute top-full mt-2 left-0 z-50">
                <InsertMenu
                  pageId={activePageId}
                  notebookId={notebookId}
                  zoom={zoom}
                  anchorRef={insertAnchorRef}
                  onInsert={(el) => {
                    addElement(activePageId, el);
                    setActiveTool("select");
                  }}
                  onClose={() => setShowInsertMenu(false)}
                />
              </div>
            )}
          </div>
        </div>

        {/* ── RIGHT ZONE ───────────────────────────────────────────────────── */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Save status */}
          <span
            className="text-xs select-none"
            style={{
              fontFamily: "system-ui",
              color: saveStatus === "saving" ? "#f59e0b"
                   : saveStatus === "saved"  ? "#34d399"
                   : saveStatus === "error"  ? "#f87171"
                   : "transparent",
              minWidth: 52,
              textAlign: "right",
              transition: "color 0.3s",
            }}
          >
            {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : saveStatus === "error" ? "Error" : ""}
          </span>

          <div className="w-px h-5 mx-0.5" style={{ background: "rgba(255,255,255,0.08)" }} />

          {/* Zoom controls */}
          <button
            onClick={onZoomOut}
            disabled={zoom <= MIN_ZOOM}
            title="Zoom out"
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/8 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <HugeiconsIcon icon={ZoomOut} size={15} strokeWidth={1.8} color="#71717a" />
          </button>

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

          <button
            onClick={onToggleAgent}
            aria-pressed={agentOpen}
            title="AI Agent"
            className={cn(
              "flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors",
              agentOpen ? "bg-violet-500/20 text-violet-300" : "text-zinc-400 hover:bg-violet-500/10 hover:text-violet-300"
            )}
            style={{ fontFamily: "system-ui" }}
          >
            <HugeiconsIcon icon={Sparkles} size={14} strokeWidth={1.8} color="currentColor" />
            AI Agent
          </button>

          <button
            title="Share"
            className="flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium transition-colors hover:bg-sky-500/10 hover:text-sky-400"
            style={{ color: "#71717a", fontFamily: "system-ui" }}
          >
            <HugeiconsIcon icon={Share2} size={14} strokeWidth={1.8} color="currentColor" />
            Share
          </button>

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

      {/* Backdrop for closing pickers */}
      {(showStickyPicker || showShapePicker || showInsertMenu) && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 10 }}
          onClick={() => {
            setShowStickyPicker(false);
            setShowShapePicker(false);
            setShowInsertMenu(false);
          }}
        />
      )}
    </>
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
    </button>
  );
}
