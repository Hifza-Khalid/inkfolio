"use client";

import { useEffect, useRef, useState } from "react";
import { PageTemplate } from "./page-template";
import { useCanvas, type CanvasElement } from "./canvas-store";
import { CanvasElementView } from "./canvas-element";

export interface PageData {
  id: string;
  pageNumber: number;
  template: string;
  content: string | null;
}

interface PageCanvasProps {
  pages: PageData[];
  activePage: number;
  zoom: number;
  onPageVisible?: (pageNumber: number) => void;
}

// A4 dimensions in px at 96 dpi
export const PAGE_W = 794;
export const PAGE_H = 1123;

export function PageCanvas({ pages, activePage, zoom, onPageVisible }: PageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // Scroll to active page when it changes from the sidebar
  useEffect(() => {
    const el = pageRefs.current.get(activePage);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [activePage]);

  // Intersection observer: report which page is most visible
  useEffect(() => {
    if (!onPageVisible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        let best: { pageNum: number; ratio: number } | null = null;
        entries.forEach((entry) => {
          const num = Number(entry.target.getAttribute("data-page-number"));
          if (!best || entry.intersectionRatio > best.ratio) {
            best = { pageNum: num, ratio: entry.intersectionRatio };
          }
        });
        const b = best as { pageNum: number; ratio: number } | null;
        if (b && b.ratio > 0) onPageVisible(b.pageNum);
      },
      { threshold: [0.1, 0.5, 0.9] }
    );
    pageRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pages, onPageVisible]);

  const scaledW = PAGE_W * zoom;
  const scaledH = PAGE_H * zoom;

  return (
    <div
      ref={containerRef}
      data-canvas-scroller
      className="flex-1 overflow-y-auto overflow-x-auto"
      style={{ background: "#1c1c1e" }}
    >
      <div
        className="flex flex-col items-center"
        style={{
          padding: `${48 * zoom}px ${32 * zoom}px`,
          gap: `${40 * zoom}px`,
          minWidth: scaledW + 64,
        }}
      >
        {pages.map((page) => (
          <PageSheet
            key={page.id}
            page={page}
            zoom={zoom}
            scaledW={scaledW}
            scaledH={scaledH}
            refCallback={(el) => {
              if (el) pageRefs.current.set(page.pageNumber, el);
              else pageRefs.current.delete(page.pageNumber);
            }}
          />
        ))}

        {/* Bottom padding so the last page isn't hidden by the floating toolbar */}
        <div style={{ height: 96 }} />
      </div>
    </div>
  );
}

// ─── Page sheet ───────────────────────────────────────────────────────────────

type Gesture =
  | { type: "move"; ids: string[]; startX: number; startY: number; orig: Record<string, { x: number; y: number }>; began: boolean }
  | { type: "resize"; id: string; handle: string; startX: number; startY: number; x: number; y: number; w: number; h: number; began: boolean }
  | { type: "pan"; startX: number; startY: number; left: number; top: number }
  | { type: "lasso"; startX: number; startY: number }
  | { type: "draw"; tool: string; startX: number; startY: number };

const SHAPE_DEFAULT: Record<string, { w: number; h: number }> = {
  "shape-rect": { w: 160, h: 100 },
  "shape-ellipse": { w: 160, h: 100 },
  "shape-line": { w: 160, h: 0 },
  "shape-arrow": { w: 160, h: 0 },
};

function PageSheet({
  page,
  zoom,
  scaledW,
  scaledH,
  refCallback,
}: {
  page: PageData;
  zoom: number;
  scaledW: number;
  scaledH: number;
  refCallback: (el: HTMLDivElement | null) => void;
}) {
  const {
    activeTool, setActiveTool, stickyColor,
    getElements, addElement, updateMany, beginChange,
    setElements, selectedIds, setSelectedIds, notebookId,
  } = useCanvas();

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const pageId = page.id;
  const gesture = useRef<Gesture | null>(null);
  const [lassoRect, setLassoRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // ── Load elements once ─────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/notebooks/${notebookId}/pages/${pageId}/elements`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const rows = (await res.json()) as Array<Omit<CanvasElement, "kind"> & { kind: string }>;
        setElements(
          pageId,
          rows.map((r) => ({ ...r, kind: r.kind as CanvasElement["kind"], props: { ...r.props, pageId } }))
        );
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebookId, pageId]);

  // ── Coordinates ────────────────────────────────────────────────────────────
  function toPage(clientX: number, clientY: number) {
    const rect = sheetRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(PAGE_W, Math.max(0, (clientX - rect.left) / zoom)),
      y: Math.min(PAGE_H, Math.max(0, (clientY - rect.top) / zoom)),
    };
  }

  // ── Global mouse listeners for the active gesture ──────────────────────────
  function startGesture(g: Gesture) {
    gesture.current = g;
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  function onMove(e: MouseEvent) {
    const g = gesture.current;
    if (!g) return;

    if (g.type === "pan") {
      const scroller = sheetRef.current?.closest<HTMLDivElement>("[data-canvas-scroller]");
      if (!scroller) return;
      scroller.scrollLeft = g.left - (e.clientX - g.startX);
      scroller.scrollTop = g.top - (e.clientY - g.startY);
      return;
    }

    const p = toPage(e.clientX, e.clientY);

    if (g.type === "lasso") {
      setLassoRect({ x: Math.min(p.x, g.startX), y: Math.min(p.y, g.startY), w: Math.abs(p.x - g.startX), h: Math.abs(p.y - g.startY) });
      return;
    }

    if (g.type === "draw") {
      setDraft({ x: Math.min(p.x, g.startX), y: Math.min(p.y, g.startY), w: Math.abs(p.x - g.startX), h: Math.abs(p.y - g.startY) });
      return;
    }

    const dx = (e.clientX - g.startX) / zoom;
    const dy = (e.clientY - g.startY) / zoom;

    if (g.type === "move") {
      if (!g.began && Math.abs(dx) + Math.abs(dy) < 3) return; // click, not drag
      if (!g.began) { beginChange(pageId); g.began = true; }
      const patches: Record<string, Partial<CanvasElement>> = {};
      for (const id of g.ids) {
        const o = g.orig[id];
        if (o) patches[id] = { x: Math.round(o.x + dx), y: Math.round(o.y + dy) };
      }
      updateMany(pageId, patches);
      return;
    }

    if (g.type === "resize") {
      if (!g.began) { beginChange(pageId); g.began = true; }
      const MIN = 24;
      let { x, y, w, h } = g;
      if (g.handle.includes("e")) w = Math.max(MIN, g.w + dx);
      if (g.handle.includes("s")) h = Math.max(MIN, g.h + dy);
      if (g.handle.includes("w")) { w = Math.max(MIN, g.w - dx); x = g.x + (g.w - w); }
      if (g.handle.includes("n")) { h = Math.max(MIN, g.h - dy); y = g.y + (g.h - h); }
      updateMany(pageId, { [g.id]: { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) } });
    }
  }

  function onUp(e: MouseEvent) {
    const g = gesture.current;
    gesture.current = null;
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    if (!g) return;

    if (g.type === "lasso") {
      const p = toPage(e.clientX, e.clientY);
      const x1 = Math.min(p.x, g.startX), x2 = Math.max(p.x, g.startX);
      const y1 = Math.min(p.y, g.startY), y2 = Math.max(p.y, g.startY);
      // Select every element the lasso rectangle touches
      setSelectedIds(
        getElements(pageId)
          .filter((el) => el.x < x2 && el.x + el.width > x1 && el.y < y2 && el.y + el.height > y1)
          .map((el) => el.id)
      );
      setLassoRect(null);
    }

    if (g.type === "draw") {
      const p = toPage(e.clientX, e.clientY);
      const dragged = Math.abs(p.x - g.startX) > 6 || Math.abs(p.y - g.startY) > 6;
      const def = SHAPE_DEFAULT[g.tool];
      const isLine = g.tool === "shape-line" || g.tool === "shape-arrow";
      const w = dragged ? Math.abs(p.x - g.startX) : def.w;
      const h = dragged ? Math.abs(p.y - g.startY) : def.h;
      const el: CanvasElement = {
        id: crypto.randomUUID(),
        kind: "shape",
        x: Math.round(dragged ? Math.min(p.x, g.startX) : g.startX),
        y: Math.round(dragged ? Math.min(p.y, g.startY) : g.startY),
        width: Math.max(isLine ? 1 : 8, Math.round(w)),
        height: Math.max(isLine ? 1 : 8, Math.round(h)),
        zIndex: 0,
        props: {
          pageId,
          shape: g.tool.replace("shape-", ""),
          stroke: "#0ea5e9",
          fill: "transparent",
          strokeWidth: 2,
          flipX: dragged && p.x < g.startX,
          flipY: dragged && p.y < g.startY,
        },
      };
      addElement(pageId, el);
      setSelectedIds([el.id]);
      setDraft(null);
      setActiveTool("select");
    }
  }

  // ── Sheet + element mouse handlers ─────────────────────────────────────────
  function handleSheetMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    const p = toPage(e.clientX, e.clientY);

    if (activeTool === "hand") {
      const scroller = sheetRef.current?.closest<HTMLDivElement>("[data-canvas-scroller]");
      if (scroller) startGesture({ type: "pan", startX: e.clientX, startY: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop });
      return;
    }

    if (activeTool === "lasso") {
      setSelectedIds([]);
      setLassoRect({ x: p.x, y: p.y, w: 0, h: 0 });
      startGesture({ type: "lasso", startX: p.x, startY: p.y });
      return;
    }

    if (activeTool === "text") {
      const el: CanvasElement = {
        id: crypto.randomUUID(), kind: "text",
        x: Math.round(p.x), y: Math.round(p.y), width: 220, height: 60, zIndex: 0,
        props: { pageId, text: "", fontSize: 14, color: "#1e293b" },
      };
      addElement(pageId, el);
      setSelectedIds([el.id]);
      setActiveTool("select");
      return;
    }

    if (activeTool === "sticky") {
      const el: CanvasElement = {
        id: crypto.randomUUID(), kind: "sticky",
        x: Math.round(p.x), y: Math.round(p.y), width: 200, height: 180, zIndex: 0,
        props: { pageId, color: stickyColor, text: "" },
      };
      addElement(pageId, el);
      setSelectedIds([el.id]);
      setActiveTool("select");
      return;
    }

    if (activeTool.startsWith("shape-")) {
      setDraft({ x: p.x, y: p.y, w: 0, h: 0 });
      startGesture({ type: "draw", tool: activeTool, startX: p.x, startY: p.y });
      return;
    }

    if (activeTool === "select") setSelectedIds([]);
  }

  function handleElementMouseDown(e: React.MouseEvent, elId: string) {
    if (e.button !== 0 || activeTool !== "select") return;
    e.stopPropagation();

    let ids: string[];
    if (e.shiftKey) {
      ids = selectedIds.includes(elId) ? selectedIds.filter((i) => i !== elId) : [...selectedIds, elId];
    } else {
      ids = selectedIds.includes(elId) ? selectedIds : [elId];
    }
    setSelectedIds(ids);
    if (!ids.includes(elId)) return;

    const orig: Record<string, { x: number; y: number }> = {};
    for (const el of getElements(pageId)) {
      if (ids.includes(el.id)) orig[el.id] = { x: el.x, y: el.y };
    }
    startGesture({ type: "move", ids, startX: e.clientX, startY: e.clientY, orig, began: false });
  }

  function handleResizeStart(e: React.MouseEvent, elId: string, handle: string) {
    if (e.button !== 0 || activeTool !== "select") return;
    e.stopPropagation();
    const el = getElements(pageId).find((x) => x.id === elId);
    if (!el) return;
    startGesture({
      type: "resize", id: elId, handle,
      startX: e.clientX, startY: e.clientY,
      x: el.x, y: el.y, w: el.width, h: el.height, began: false,
    });
  }

  const elements = getElements(pageId);
  const cursor =
    activeTool === "hand" ? "grab"
    : activeTool === "select" ? "default"
    : "crosshair";

  return (
    <div
      ref={(el) => {
        sheetRef.current = el;
        refCallback(el);
      }}
      data-page-number={page.pageNumber}
      data-page-id={page.id}
      onMouseDown={handleSheetMouseDown}
      style={{
        width: scaledW,
        height: scaledH,
        flexShrink: 0,
        position: "relative",
        background: "#ffffff",
        borderRadius: 4 * zoom,
        boxShadow: "0 4px 32px rgba(0,0,0,0.5), 0 1px 4px rgba(0,0,0,0.3)",
        overflow: "hidden",
        cursor,
        userSelect: activeTool === "select" ? undefined : "none",
      }}
    >
      <PageTemplate template={page.template} scale={zoom} />

      {elements.map((el) => (
        <CanvasElementView
          key={el.id}
          el={el}
          pageId={pageId}
          zoom={zoom}
          isSelected={selectedIds.includes(el.id)}
          activeTool={activeTool}
          onMouseDown={handleElementMouseDown}
          onResizeStart={handleResizeStart}
        />
      ))}

      {/* Lasso + shape draft overlays */}
      {lassoRect && (
        <div
          style={{
            position: "absolute",
            left: lassoRect.x * zoom, top: lassoRect.y * zoom,
            width: lassoRect.w * zoom, height: lassoRect.h * zoom,
            border: "1.5px dashed #38bdf8", background: "rgba(56,189,248,0.08)",
            zIndex: 9999, pointerEvents: "none",
          }}
        />
      )}
      {draft && (
        <div
          style={{
            position: "absolute",
            left: draft.x * zoom, top: draft.y * zoom,
            width: draft.w * zoom, height: draft.h * zoom,
            border: "1.5px dashed #38bdf8",
            borderRadius: activeTool === "shape-ellipse" ? "50%" : 2,
            zIndex: 9999, pointerEvents: "none",
          }}
        />
      )}

      {/* Page number */}
      <div
        style={{
          position: "absolute", bottom: 20 * zoom, left: "50%",
          transform: "translateX(-50%)", fontSize: 11 * zoom, color: "#94a3b8",
          fontFamily: "system-ui, sans-serif", userSelect: "none", pointerEvents: "none",
        }}
      >
        {page.pageNumber}
      </div>

      {elements.length === 0 && (
        <div
          style={{
            position: "absolute", top: "45%", left: "50%",
            transform: "translate(-50%, -50%)", textAlign: "center",
            pointerEvents: "none", userSelect: "none",
          }}
        >
          <div style={{ fontSize: 13 * zoom, color: "#cbd5e1", fontFamily: "system-ui, sans-serif" }}>
            Pick a tool or press + Insert to start
          </div>
        </div>
      )}
    </div>
  );
}
