"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PageTemplate } from "./page-template";
import { useCanvas, type CanvasElement } from "./canvas-store";
import { CanvasElementView } from "./canvas-element";
import { InkDefs } from "./stroke";
import { buildStrokeElement, eraseAt, lassoHits, outlinePath, type InkTool, type Pt } from "./ink";
import { useToolSettings } from "./tool-settings-store";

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
      <InkDefs />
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

        {/* Room so the last page isn't hidden by the tool tray */}
        <div style={{ height: 180 }} />
      </div>
    </div>
  );
}

// ─── Page sheet ───────────────────────────────────────────────────────────────

type Gesture =
  | { type: "move"; ids: string[]; startX: number; startY: number; orig: Record<string, { x: number; y: number }>; began: boolean }
  | { type: "resize"; id: string; handle: string; startX: number; startY: number; x: number; y: number; w: number; h: number; began: boolean }
  | { type: "pan"; startX: number; startY: number; left: number; top: number }
  | { type: "lasso"; pts: number[][] }
  | { type: "draw"; tool: string; startX: number; startY: number }
  | { type: "ink"; tool: InkTool; color: string; size: number; opacity: number; sim: boolean; pts: Pt[] }
  | { type: "erase"; last: { x: number; y: number }; began: boolean };

const SHAPE_DEFAULT: Record<string, { w: number; h: number }> = {
  "shape-rect": { w: 160, h: 100 },
  "shape-ellipse": { w: 160, h: 100 },
  "shape-line": { w: 160, h: 0 },
  "shape-arrow": { w: 160, h: 0 },
};

const isInkTool = (t: string): t is InkTool => t === "pen" || t === "pencil" || t === "highlighter";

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
    getElements, addElement, updateMany, beginChange, mutateElements,
    setElements, selectedIds, setSelectedIds, notebookId, isLoaded, proposal,
  } = useCanvas();
  const toolSettings = useToolSettings();

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const pageId = page.id;
  const gesture = useRef<Gesture | null>(null);
  const [lassoPts, setLassoPts] = useState<number[][] | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [liveInk, setLiveInk] = useState<{ tool: InkTool; color: string; size: number; opacity: number; sim: boolean; pts: Pt[] } | null>(null);
  const [eraserPos, setEraserPos] = useState<{ x: number; y: number } | null>(null);

  // ── Load elements once ─────────────────────────────────────────────────────
  useEffect(() => {
    // Pages created by the agent are already populated in the store
    if (isLoaded(pageId)) return;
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

  // ── Global pointer listeners for the active gesture ────────────────────────
  function startGesture(g: Gesture) {
    gesture.current = g;
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
  }

  function onMove(e: PointerEvent) {
    const g = gesture.current;
    if (!g) return;

    if (g.type === "pan") {
      const scroller = sheetRef.current?.closest<HTMLDivElement>("[data-canvas-scroller]");
      if (!scroller) return;
      scroller.scrollLeft = g.left - (e.clientX - g.startX);
      scroller.scrollTop = g.top - (e.clientY - g.startY);
      return;
    }

    if (g.type === "ink") {
      // Coalesced events give every hardware sample, so fast strokes stay smooth
      const evs = e.getCoalescedEvents?.() ?? [];
      for (const ev of evs.length ? evs : [e]) {
        const p = toPage(ev.clientX, ev.clientY);
        const last = g.pts[g.pts.length - 1];
        if (last && Math.hypot(p.x - last[0], p.y - last[1]) < 0.6) continue;
        g.pts.push([p.x, p.y, g.sim ? 0.5 : ev.pressure || 0.5]);
      }
      setLiveInk({ tool: g.tool, color: g.color, size: g.size, opacity: g.opacity, sim: g.sim, pts: [...g.pts] });
      return;
    }

    if (g.type === "erase") {
      const { size, mode } = toolSettings.eraser;
      const evs = e.getCoalescedEvents?.() ?? [];
      for (const ev of evs.length ? evs : [e]) {
        const p = toPage(ev.clientX, ev.clientY);
        const next = eraseAt(getElements(pageId), g.last, p, size / 2, mode, pageId);
        if (next) {
          if (!g.began) { beginChange(pageId); g.began = true; }
          mutateElements(pageId, next);
        }
        g.last = p;
        setEraserPos(p);
      }
      return;
    }

    const p = toPage(e.clientX, e.clientY);

    if (g.type === "lasso") {
      g.pts.push([p.x, p.y]);
      setLassoPts([...g.pts]);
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

  function onUp(e: PointerEvent) {
    const g = gesture.current;
    gesture.current = null;
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", onUp);
    document.removeEventListener("pointercancel", onUp);
    if (!g) return;

    if (g.type === "ink") {
      setLiveInk(null);
      if (g.pts.length > 0 && e.type !== "pointercancel") {
        const el = buildStrokeElement(
          g.pts,
          { tool: g.tool, color: g.color, size: g.size, opacity: g.opacity, sim: g.sim },
          pageId
        );
        addElement(pageId, el);
      }
      return;
    }

    if (g.type === "erase") {
      setEraserPos(null);
      return;
    }

    if (g.type === "lasso") {
      const hits = lassoHits(getElements(pageId), g.pts);
      setSelectedIds(hits);
      setLassoPts(null);
      if (hits.length > 0) setActiveTool("select"); // ready to move / copy / delete
      return;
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

  // ── Sheet + element pointer handlers ───────────────────────────────────────
  function handleSheetPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const p = toPage(e.clientX, e.clientY);

    if (activeTool === "hand") {
      const scroller = sheetRef.current?.closest<HTMLDivElement>("[data-canvas-scroller]");
      if (scroller) startGesture({ type: "pan", startX: e.clientX, startY: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop });
      return;
    }

    if (isInkTool(activeTool)) {
      const s = toolSettings[activeTool];
      const sim = e.pointerType !== "pen";
      setSelectedIds([]);
      const pts: Pt[] = [[p.x, p.y, sim ? 0.5 : e.pressure || 0.5]];
      setLiveInk({ tool: activeTool, color: s.color, size: s.size, opacity: s.opacity, sim, pts: [...pts] });
      startGesture({ type: "ink", tool: activeTool, color: s.color, size: s.size, opacity: s.opacity, sim, pts });
      return;
    }

    if (activeTool === "eraser") {
      setSelectedIds([]);
      const { size, mode } = toolSettings.eraser;
      const next = eraseAt(getElements(pageId), p, p, size / 2, mode, pageId);
      let began = false;
      if (next) { beginChange(pageId); began = true; mutateElements(pageId, next); }
      setEraserPos(p);
      startGesture({ type: "erase", last: p, began });
      return;
    }

    if (activeTool === "lasso") {
      setSelectedIds([]);
      setLassoPts([[p.x, p.y]]);
      startGesture({ type: "lasso", pts: [[p.x, p.y]] });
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

  function handleSheetPointerMove(e: React.PointerEvent) {
    if (activeTool === "eraser" && !gesture.current) setEraserPos(toPage(e.clientX, e.clientY));
  }

  function handleElementPointerDown(e: React.MouseEvent, elId: string) {
    const pe = e as React.PointerEvent;
    if ((pe.pointerType === "mouse" && e.button !== 0) || activeTool !== "select") return;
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
    const pe = e as React.PointerEvent;
    if ((pe.pointerType === "mouse" && e.button !== 0) || activeTool !== "select") return;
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
  const mine = proposal && proposal.pageId === pageId ? proposal : null;
  const patches = mine?.updates ?? {};
  const previews: CanvasElement[] = mine
    ? [
        ...elements.filter((el) => patches[el.id]).map((el) => ({ ...el, ...patches[el.id] })),
        ...mine.adds,
      ]
    : [];
  const drawing = activeTool !== "select";
  const cursor =
    activeTool === "hand" ? "grab"
    : activeTool === "select" ? "default"
    : activeTool === "eraser" ? "none"
    : "crosshair";

  const liveD = useMemo(
    () => (liveInk ? outlinePath(liveInk.pts, liveInk.tool, liveInk.size, liveInk.sim, false) : ""),
    [liveInk]
  );

  return (
    <div
      ref={(el) => {
        sheetRef.current = el;
        refCallback(el);
      }}
      data-page-number={page.pageNumber}
      data-page-id={page.id}
      onPointerDown={handleSheetPointerDown}
      onPointerMove={handleSheetPointerMove}
      onPointerLeave={() => { if (!gesture.current) setEraserPos(null); }}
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
        // Tools own the touch gestures; with Select the page still scrolls by touch
        touchAction: drawing ? "none" : "auto",
        userSelect: drawing ? "none" : undefined,
      }}
    >
      <PageTemplate template={page.template} scale={zoom} />

      {elements.map((el) =>
        patches[el.id] ? null : (
          <CanvasElementView
            key={el.id}
            el={el}
            pageId={pageId}
            zoom={zoom}
            isSelected={selectedIds.includes(el.id)}
            activeTool={activeTool}
            onMouseDown={handleElementPointerDown}
            onResizeStart={handleResizeStart}
          />
        )
      )}

      {/* AI proposal: outlined preview until the user presses Keep or Discard */}
      {previews.map((el) => (
        <CanvasElementView
          key={`preview-${el.id}`}
          el={el}
          pageId={pageId}
          zoom={zoom}
          isSelected={false}
          activeTool={activeTool}
          onMouseDown={handleElementPointerDown}
          onResizeStart={handleResizeStart}
          preview
        />
      ))}

      {/* Overlays share the page coordinate space via viewBox, so they scale with zoom */}
      <svg
        width={scaledW}
        height={scaledH}
        viewBox={`0 0 ${PAGE_W} ${PAGE_H}`}
        style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 9999 }}
      >
        {liveInk && (
          <path
            d={liveD}
            fill={liveInk.color}
            fillOpacity={liveInk.opacity}
            filter={liveInk.tool === "pencil" ? "url(#nb-pencil-grain)" : undefined}
          />
        )}
        {lassoPts && lassoPts.length > 1 && (
          <polygon
            points={lassoPts.map((q) => q.join(",")).join(" ")}
            fill="rgba(56,189,248,0.10)"
            stroke="#38bdf8"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {draft && (
          activeTool === "shape-ellipse" ? (
            <ellipse
              cx={draft.x + draft.w / 2} cy={draft.y + draft.h / 2} rx={draft.w / 2} ry={draft.h / 2}
              fill="none" stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke"
            />
          ) : (
            <rect
              x={draft.x} y={draft.y} width={draft.w} height={draft.h}
              fill="none" stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke"
            />
          )
        )}
        {activeTool === "eraser" && eraserPos && (
          <circle
            cx={eraserPos.x} cy={eraserPos.y} r={toolSettings.eraser.size / 2}
            fill="rgba(255,255,255,0.35)" stroke="#475569" strokeWidth={1.25} vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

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

      {elements.length === 0 && previews.length === 0 && !liveInk && (
        <div
          style={{
            position: "absolute", top: "45%", left: "50%",
            transform: "translate(-50%, -50%)", textAlign: "center",
            pointerEvents: "none", userSelect: "none",
          }}
        >
          <div style={{ fontSize: 13 * zoom, color: "#cbd5e1", fontFamily: "system-ui, sans-serif" }}>
            Pick a tool from the tray to start
          </div>
        </div>
      )}
    </div>
  );
}
