"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  FilePlus,
  Duplicate,
  Trash2,
  MoreVertical,
  LayoutTemplate,
} from "@hugeicons/core-free-icons";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { PageTemplate, templateLabel } from "./page-template";
import { cn } from "@/lib/utils";
import type { PageData } from "./page-canvas";
import { PageThumbElements } from "./page-thumb-elements";

interface PageSidebarProps {
  open: boolean;
  notebookId: string;
  pages: PageData[];
  activePage: number;
  onPageSelect: (pageNumber: number) => void;
  onPageAdded: (page: PageData) => void;
  onPageDeleted: (pageId: string) => void;
  onPageDuplicated: (page: PageData) => void;
  onTemplateChange: (pageId: string, template: string) => void;
}

const THUMB_W = 112;
const THUMB_H = 158; // A4 ratio ≈ 1:1.414

const TEMPLATE_OPTIONS = [
  { id: "blank",    label: "Blank" },
  { id: "lined",    label: "Lined" },
  { id: "grid",     label: "Grid" },
  { id: "dotted",   label: "Dotted" },
  { id: "daily",    label: "Daily Planner" },
  { id: "weekly",   label: "Weekly Planner" },
  { id: "monthly",  label: "Monthly Planner" },
  { id: "cornell",  label: "Cornell Notes" },
  { id: "project-plan", label: "Project Plan" },
  { id: "tech-notes",   label: "Technical Notes" },
];

export function PageSidebar({
  open,
  notebookId,
  pages,
  activePage,
  onPageSelect,
  onPageAdded,
  onPageDeleted,
  onPageDuplicated,
  onTemplateChange,
}: PageSidebarProps) {
  const [loadingPageId, setLoadingPageId] = useState<string | null>(null);

  async function addPage(afterPageNumber: number) {
    const res = await fetch(`/api/notebooks/${notebookId}/pages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ insertAfterPageNumber: afterPageNumber }),
    });
    if (res.ok) {
      const page: PageData = await res.json();
      onPageAdded(page);
    }
  }

  async function deletePage(page: PageData) {
    if (pages.length <= 1) return;
    setLoadingPageId(page.id);
    const res = await fetch(`/api/notebooks/${notebookId}/pages/${page.id}`, { method: "DELETE" });
    if (res.ok) onPageDeleted(page.id);
    setLoadingPageId(null);
  }

  async function duplicatePage(page: PageData) {
    setLoadingPageId(page.id);
    const res = await fetch(`/api/notebooks/${notebookId}/pages/${page.id}`, { method: "POST" });
    if (res.ok) {
      const newPage: PageData = await res.json();
      onPageDuplicated(newPage);
    }
    setLoadingPageId(null);
  }

  async function changeTemplate(page: PageData, template: string) {
    const res = await fetch(`/api/notebooks/${notebookId}/pages/${page.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ template }),
    });
    if (res.ok) onTemplateChange(page.id, template);
  }

  return (
    <aside
      className="flex flex-col shrink-0 overflow-hidden transition-all duration-300 ease-in-out"
      style={{
        width: open ? 160 : 0,
        borderRight: open ? "1px solid rgba(255,255,255,0.07)" : "none",
        background: "rgba(13,13,15,0.95)",
        backdropFilter: "blur(12px)",
      }}
    >
      {open && (
        <>
          {/* Header */}
          <div
            className="shrink-0 flex items-center justify-between px-3 py-2.5"
            style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}
          >
            <span style={{ fontSize: 11, fontWeight: 600, color: "#71717a", letterSpacing: "0.06em", textTransform: "uppercase", fontFamily: "system-ui" }}>
              Pages
            </span>
            <button
              onClick={() => addPage(pages[pages.length - 1]?.pageNumber ?? 0)}
              title="Add page"
              className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors"
            >
              <HugeiconsIcon icon={FilePlus} size={14} color="#71717a" strokeWidth={1.6} />
            </button>
          </div>

          {/* Page list */}
          <div className="flex-1 overflow-y-auto py-2 px-2 space-y-1.5">
            {pages.map((page) => (
              <PageThumbnailItem
                key={page.id}
                page={page}
                isActive={activePage === page.pageNumber}
                isLoading={loadingPageId === page.id}
                canDelete={pages.length > 1}
                onSelect={() => onPageSelect(page.pageNumber)}
                onAddAfter={() => addPage(page.pageNumber)}
                onDelete={() => deletePage(page)}
                onDuplicate={() => duplicatePage(page)}
                onTemplateChange={(tpl) => changeTemplate(page, tpl)}
              />
            ))}
          </div>

          {/* Footer: add page */}
          <div
            className="shrink-0 px-3 py-3"
            style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}
          >
            <button
              onClick={() => addPage(pages[pages.length - 1]?.pageNumber ?? 0)}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors hover:bg-white/10"
              style={{ color: "#52525b", fontSize: 11 }}
            >
              <HugeiconsIcon icon={FilePlus} size={13} strokeWidth={1.6} color="#52525b" />
              Add page
            </button>
          </div>
        </>
      )}
    </aside>
  );
}

// ─── Thumbnail item ───────────────────────────────────────────────────────────

function PageThumbnailItem({
  page,
  isActive,
  isLoading,
  canDelete,
  onSelect,
  onAddAfter,
  onDelete,
  onDuplicate,
  onTemplateChange,
}: {
  page: PageData;
  isActive: boolean;
  isLoading: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onAddAfter: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onTemplateChange: (tpl: string) => void;
}) {
  const [showTemplates, setShowTemplates] = useState(false);
  const scale = THUMB_W / 794;

  return (
    <div className="group relative">
      <button
        onClick={onSelect}
        className={cn(
          "w-full flex flex-col items-center gap-1.5 rounded-xl p-1.5 transition-all",
          isActive
            ? "bg-sky-500/15 ring-1 ring-sky-500/40"
            : "hover:bg-white/5"
        )}
        style={{ opacity: isLoading ? 0.5 : 1 }}
      >
        {/* Thumbnail */}
        <div
          style={{
            width: THUMB_W,
            height: THUMB_H,
            borderRadius: 4,
            overflow: "hidden",
            position: "relative",
            background: "#ffffff",
            boxShadow: isActive
              ? "0 0 0 2px #0ea5e9, 0 4px 12px rgba(0,0,0,0.4)"
              : "0 2px 8px rgba(0,0,0,0.4)",
            flexShrink: 0,
          }}
        >
          <PageTemplate template={page.template} scale={scale} />
          <PageThumbElements pageId={page.id} scale={scale} />
        </div>

        {/* Page number */}
        <span
          style={{
            fontSize: 10,
            fontFamily: "system-ui, sans-serif",
            color: isActive ? "#38bdf8" : "#52525b",
            fontWeight: isActive ? 600 : 400,
          }}
        >
          {page.pageNumber}
        </span>
      </button>

      {/* 3-dot menu — visible on hover or when active */}
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <DropdownMenu>
          <DropdownMenuTrigger
            onClick={(e) => e.stopPropagation()}
            className="w-5 h-5 rounded flex items-center justify-center text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors outline-none"
          >
            <HugeiconsIcon icon={MoreVertical} size={12} strokeWidth={2} color="currentColor" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="right"
            align="start"
            sideOffset={6}
            className="w-48 bg-zinc-900 border-zinc-800"
          >
            <DropdownMenuItem
              className="gap-2 text-zinc-300 focus:bg-zinc-800 focus:text-white cursor-pointer text-xs"
              onClick={(e) => { e.preventDefault(); onAddAfter(); }}
            >
              <HugeiconsIcon icon={FilePlus} size={13} strokeWidth={1.6} color="#71717a" />
              Add page after
            </DropdownMenuItem>

            <DropdownMenuItem
              className="gap-2 text-zinc-300 focus:bg-zinc-800 focus:text-white cursor-pointer text-xs"
              onClick={(e) => { e.preventDefault(); onDuplicate(); }}
            >
              <HugeiconsIcon icon={Duplicate} size={13} strokeWidth={1.6} color="#71717a" />
              Duplicate
            </DropdownMenuItem>

            {/* Change template sub-menu (expanded inline for simplicity) */}
            <DropdownMenuItem
              className="gap-2 text-zinc-300 focus:bg-zinc-800 focus:text-white cursor-pointer text-xs"
              onClick={(e) => { e.preventDefault(); setShowTemplates(!showTemplates); }}
            >
              <HugeiconsIcon icon={LayoutTemplate} size={13} strokeWidth={1.6} color="#71717a" />
              Change template
            </DropdownMenuItem>

            {showTemplates && (
              <div className="px-2 pb-1">
                {TEMPLATE_OPTIONS.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => { onTemplateChange(tpl.id); setShowTemplates(false); }}
                    className={cn(
                      "w-full text-left text-[11px] px-2 py-1 rounded transition-colors",
                      page.template === tpl.id
                        ? "text-sky-400 bg-sky-500/10"
                        : "text-zinc-400 hover:text-white hover:bg-zinc-800"
                    )}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}

            {canDelete && (
              <>
                <DropdownMenuSeparator className="bg-zinc-800" />
                <DropdownMenuItem
                  className="gap-2 text-red-400 focus:bg-red-950/60 focus:text-red-300 cursor-pointer text-xs"
                  onClick={(e) => { e.preventDefault(); onDelete(); }}
                >
                  <HugeiconsIcon icon={Trash2} size={13} strokeWidth={1.6} color="#f87171" />
                  Delete page
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
