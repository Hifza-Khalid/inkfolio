"use client";

/**
 * InsertMenu — the (+) popup that lets users add:
 * Table, Link, Code block, Equation, List, Ordered list, Checklist
 */

import React, { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Table,
  Link,
  Code,
  MathIcon as MathSquare,
  List,
  ListOrdered,
  ListChecks as CheckList,
} from "@hugeicons/core-free-icons";
import type { CanvasElement } from "./canvas-store";

interface InsertMenuProps {
  pageId: string;
  notebookId: string;
  zoom: number;
  onInsert: (el: CanvasElement) => void;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLButtonElement | null>;
}

interface InsertItem {
  id: string;
  label: string;
  icon: Parameters<typeof HugeiconsIcon>[0]["icon"];
  description: string;
}

const INSERT_ITEMS: InsertItem[] = [
  {
    id: "insert-table",
    label: "Table",
    icon: Table,
    description: "Editable grid",
  },
  {
    id: "insert-link",
    label: "Link / Embed",
    icon: Link,
    description: "Link card with preview",
  },
  {
    id: "insert-code",
    label: "Code block",
    icon: Code,
    description: "Syntax-highlighted code",
  },
  {
    id: "insert-equation",
    label: "Equation",
    icon: MathSquare,
    description: "KaTeX math equation",
  },
  {
    id: "insert-list",
    label: "List",
    icon: List,
    description: "Bullet list",
  },
  {
    id: "insert-olist",
    label: "Numbered list",
    icon: ListOrdered,
    description: "Ordered list",
  },
  {
    id: "insert-checklist",
    label: "Checklist",
    icon: CheckList,
    description: "To-do checklist",
  },
];

// Default dimensions per type
const DEFAULT_SIZES: Record<string, { w: number; h: number }> = {
  "insert-table":     { w: 340, h: 200 },
  "insert-link":      { w: 300, h: 180 },
  "insert-code":      { w: 340, h: 200 },
  "insert-equation":  { w: 280, h: 120 },
  "insert-list":      { w: 260, h: 180 },
  "insert-olist":     { w: 260, h: 180 },
  "insert-checklist": { w: 260, h: 180 },
};

export function InsertMenu({ pageId, notebookId: _notebookId, zoom: _zoom, onInsert, onClose }: InsertMenuProps) {
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLoading, setLinkLoading] = useState(false);

  async function handleInsert(item: InsertItem) {
    const size = DEFAULT_SIZES[item.id] ?? { w: 280, h: 160 };

    if (item.id === "insert-link") {
      // Show inline URL input — handled separately below
      return;
    }

    const props: Record<string, unknown> = { pageId };

    if (item.id === "insert-table") {
      props.rows = 3;
      props.cols = 3;
      props.data = Array.from({ length: 3 }, () => Array(3).fill(""));
    } else if (item.id === "insert-code") {
      props.code = "";
      props.language = "javascript";
    } else if (item.id === "insert-equation") {
      props.latex = "";
    } else if (item.id.startsWith("insert-list") || item.id === "insert-checklist" || item.id === "insert-olist") {
      props.items = [""];
      props.checked = [];
    }

    const el: CanvasElement = {
      id: crypto.randomUUID(),
      kind: item.id as CanvasElement["kind"],
      x: 120,
      y: 120,
      width: size.w,
      height: size.h,
      zIndex: 0,
      props,
    };

    onInsert(el);
    onClose();
  }

  async function handleLinkInsert() {
    if (!linkUrl.trim()) return;
    setLinkLoading(true);
    try {
      const res = await fetch(`/api/link-preview?url=${encodeURIComponent(linkUrl.trim())}`);
      const meta = res.ok ? await res.json() : null;

      const isVideo = meta?.type === "video";
      const size = isVideo ? { w: 480, h: 270 } : { w: 300, h: meta?.image ? 200 : 130 };

      const el: CanvasElement = {
        id: crypto.randomUUID(),
        kind: "insert-link",
        x: 120,
        y: 120,
        width: size.w,
        height: size.h,
        zIndex: 0,
        props: { pageId, url: linkUrl.trim(), meta },
      };

      onInsert(el);
      onClose();
    } finally {
      setLinkLoading(false);
    }
  }

  const [showLink, setShowLink] = useState(false);

  return (
    <div
      style={{
        background: "rgba(15,23,42,0.97)",
        backdropFilter: "blur(16px)",
        border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 14,
        padding: "8px",
        width: 260,
        boxShadow: "0 16px 48px rgba(0,0,0,0.5)",
        zIndex: 1000,
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        style={{
          fontSize: 10,
          fontWeight: 600,
          color: "#52525b",
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          padding: "4px 8px 6px",
          fontFamily: "system-ui",
        }}
      >
        Insert
      </div>

      {INSERT_ITEMS.map((item) => {
        const isLink = item.id === "insert-link";
        return (
          <div key={item.id}>
            <button
              onClick={() => {
                if (isLink) {
                  setShowLink((v) => !v);
                } else {
                  void handleInsert(item);
                }
              }}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "7px 8px",
                borderRadius: 8,
                background: "transparent",
                border: "none",
                cursor: "pointer",
                transition: "background 0.12s",
                textAlign: "left",
              }}
              onMouseEnter={(e) =>
                ((e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.07)")
              }
              onMouseLeave={(e) =>
                ((e.currentTarget as HTMLButtonElement).style.background = "transparent")
              }
            >
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  background: "rgba(56,189,248,0.1)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <HugeiconsIcon icon={item.icon} size={15} strokeWidth={1.7} color="#38bdf8" />
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, color: "#e4e4e7", fontFamily: "system-ui" }}>
                  {item.label}
                </div>
                <div style={{ fontSize: 10, color: "#71717a", fontFamily: "system-ui" }}>
                  {item.description}
                </div>
              </div>
            </button>

            {isLink && showLink && (
              <div style={{ padding: "4px 8px 8px", display: "flex", gap: 6 }}>
                <input
                  autoFocus
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void handleLinkInsert()}
                  placeholder="Paste URL…"
                  style={{
                    flex: 1,
                    background: "rgba(255,255,255,0.07)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: 6,
                    padding: "5px 8px",
                    fontSize: 12,
                    color: "#e4e4e7",
                    outline: "none",
                    fontFamily: "system-ui",
                  }}
                />
                <button
                  onClick={() => void handleLinkInsert()}
                  disabled={linkLoading || !linkUrl.trim()}
                  style={{
                    background: "#0ea5e9",
                    border: "none",
                    borderRadius: 6,
                    padding: "5px 10px",
                    fontSize: 12,
                    color: "white",
                    cursor: "pointer",
                    fontFamily: "system-ui",
                    opacity: linkLoading || !linkUrl.trim() ? 0.5 : 1,
                  }}
                >
                  {linkLoading ? "…" : "Add"}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
