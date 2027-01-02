"use client";

/**
 * CanvasElementView — renders a single positioned element on the page.
 * Handles: drag-to-move, corner resize, selection highlight, inline edit.
 */

import React, { useState, useEffect } from "react";
import "katex/dist/katex.min.css";
import { useCanvas, type CanvasElement } from "./canvas-store";
import { StrokeSvg } from "./stroke";

// ─── Sticky note ─────────────────────────────────────────────────────────────

const STICKY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  yellow:  { bg: "#fef9c3", text: "#713f12", border: "#fde047" },
  pink:    { bg: "#fce7f3", text: "#831843", border: "#f9a8d4" },
  blue:    { bg: "#dbeafe", text: "#1e3a8a", border: "#93c5fd" },
  green:   { bg: "#dcfce7", text: "#14532d", border: "#86efac" },
  purple:  { bg: "#ede9fe", text: "#3b0764", border: "#c4b5fd" },
  orange:  { bg: "#ffedd5", text: "#7c2d12", border: "#fdba74" },
  default: { bg: "#fef9c3", text: "#713f12", border: "#fde047" },
};

function StickyNoteEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const { updateElement } = useCanvas();
  const pageId = el.props.pageId as string;
  const color = (el.props.color as string) ?? "yellow";
  const theme = STICKY_COLORS[color] ?? STICKY_COLORS.default;
  const text = (el.props.text as string) ?? "";

  function commitText(val: string) {
    updateElement(pageId, el.id, { props: { ...el.props, text: val } });
  }

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: theme.bg,
        border: `1.5px solid ${theme.border}`,
        borderRadius: 8 * zoom,
        padding: `${10 * zoom}px`,
        boxSizing: "border-box",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <textarea
        value={text}
        onChange={(e) => commitText(e.target.value)}
        placeholder="Write something…"
        style={{
          flex: 1,
          background: "transparent",
          border: "none",
          outline: "none",
          resize: "none",
          fontSize: 13 * zoom,
          lineHeight: 1.5,
          color: theme.text,
          fontFamily: "system-ui, sans-serif",
          cursor: "text",
          width: "100%",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      />
    </div>
  );
}

// ─── Shape ────────────────────────────────────────────────────────────────────

function ShapeEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const shape = el.props.shape as string;
  const fill = (el.props.fill as string) ?? "transparent";
  const stroke = (el.props.stroke as string) ?? "#38bdf8";
  const strokeWidth = ((el.props.strokeWidth as number) ?? 2) * zoom;
  const label = el.props.label as string | undefined;
  const w = el.width * zoom;
  const h = el.height * zoom;

  if (shape === "line" || shape === "arrow") {
    const arrowHead = shape === "arrow";
    const dir = el.props.dir as string | undefined; // straight lines set by the AI agent
    const sw = strokeWidth;
    let x1 = el.props.flipX ? w - sw : sw;
    let y1 = el.props.flipY ? h - sw : sw;
    let x2 = el.props.flipX ? sw : w - sw;
    let y2 = el.props.flipY ? sw : h - sw;
    if (dir === "right") { x1 = sw; x2 = w - sw; y1 = y2 = h / 2; }
    if (dir === "left") { x1 = w - sw; x2 = sw; y1 = y2 = h / 2; }
    if (dir === "down") { y1 = sw; y2 = h - sw; x1 = x2 = w / 2; }
    if (dir === "up") { y1 = h - sw; y2 = sw; x1 = x2 = w / 2; }
    return (
      <svg width={w} height={h} style={{ position: "absolute", top: 0, left: 0, overflow: "visible" }}>
        <defs>
          {arrowHead && (
            <marker id={`arrow-${el.id}`} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
              <path d="M0,0 L0,6 L8,3 z" fill={stroke} />
            </marker>
          )}
        </defs>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={stroke}
          strokeWidth={strokeWidth}
          markerEnd={arrowHead ? `url(#arrow-${el.id})` : undefined}
        />
      </svg>
    );
  }

  const caption = label ? (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: 6 * zoom,
        overflow: "hidden",
        fontSize: 13 * zoom,
        lineHeight: 1.25,
        fontFamily: "system-ui, sans-serif",
        color: "#0f172a",
        pointerEvents: "none",
      }}
    >
      {label}
    </div>
  ) : null;

  if (shape === "ellipse") {
    return (
      <>
        <svg width={w} height={h} style={{ position: "absolute", top: 0, left: 0 }}>
          <ellipse
            cx={w / 2}
            cy={h / 2}
            rx={w / 2 - strokeWidth}
            ry={h / 2 - strokeWidth}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
        </svg>
        {caption}
      </>
    );
  }

  // Default: rect
  return (
    <>
      <svg width={w} height={h} style={{ position: "absolute", top: 0, left: 0 }}>
        <rect
          x={strokeWidth / 2}
          y={strokeWidth / 2}
          width={w - strokeWidth}
          height={h - strokeWidth}
          rx={4 * zoom}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </svg>
      {caption}
    </>
  );
}
// ─── Text box ─────────────────────────────────────────────────────────────────

function TextEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const { updateElement } = useCanvas();
  const pageId = el.props.pageId as string;
  const text = (el.props.text as string) ?? "";

  function commit(val: string) {
    updateElement(pageId, el.id, { props: { ...el.props, text: val } });
  }

  return (
    <textarea
      value={text}
      onChange={(e) => commit(e.target.value)}
      placeholder="Type here…"
      style={{
        width: "100%",
        height: "100%",
        background: "transparent",
        border: "1px dashed rgba(56,189,248,0.4)",
        outline: "none",
        resize: "none",
        padding: `${6 * zoom}px`,
        fontSize: ((el.props.fontSize as number) ?? 14) * zoom,
        fontWeight: el.props.bold ? 700 : 400,
        color: (el.props.color as string) ?? "#1e293b",
        fontFamily: "system-ui, sans-serif",
        boxSizing: "border-box",
        cursor: "text",
        borderRadius: 4 * zoom,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}

// ─── Image ────────────────────────────────────────────────────────────────────

function ImageEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const src = el.props.src as string;
  return (
    <div style={{ width: "100%", height: "100%", overflow: "hidden", borderRadius: 4 * zoom }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={(el.props.alt as string) ?? ""}
        style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }}
        draggable={false}
      />
    </div>
  );
}

// ─── File card ────────────────────────────────────────────────────────────────

function FileCardEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const name = el.props.filename as string;
  const url  = el.props.downloadUrl as string;
  const size = el.props.sizeMb as number | undefined;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10 * zoom,
        padding: `${12 * zoom}px`,
        width: "100%",
        height: "100%",
        background: "#f8fafc",
        border: "1.5px solid #e2e8f0",
        borderRadius: 10 * zoom,
        textDecoration: "none",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        style={{
          width: 36 * zoom,
          height: 36 * zoom,
          borderRadius: 8 * zoom,
          background: "#3b82f6",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          fontSize: 16 * zoom,
        }}
      >
        📄
      </div>
      <div style={{ flex: 1, overflow: "hidden" }}>
        <div
          style={{
            fontSize: 12 * zoom,
            fontWeight: 600,
            color: "#0f172a",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {name}
        </div>
        {size !== undefined && (
          <div style={{ fontSize: 10 * zoom, color: "#64748b", marginTop: 2 * zoom }}>
            {size.toFixed(1)} MB
          </div>
        )}
      </div>
    </a>
  );
}

// ─── Insert-menu elements ─────────────────────────────────────────────────────

function InsertTableEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const rows = (el.props.rows as number) ?? 3;
  const cols = (el.props.cols as number) ?? 3;
  const data = (el.props.data as string[][]) ?? Array.from({ length: rows }, () => Array(cols).fill(""));
  const { updateElement } = useCanvas();
  const pageId = el.props.pageId as string;

  function setCell(r: number, c: number, v: string) {
    const next = data.map((row, ri) => row.map((cell, ci) => (ri === r && ci === c ? v : cell)));
    updateElement(pageId, el.id, { props: { ...el.props, data: next } });
  }

  return (
    <div style={{ width: "100%", height: "100%", overflow: "auto" }} onPointerDown={(e) => e.stopPropagation()}>
      <table style={{ borderCollapse: "collapse", fontSize: 12 * zoom, fontFamily: "system-ui" }}>
        <tbody>
          {data.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td
                  key={c}
                  style={{
                    border: "1px solid #e2e8f0",
                    padding: `${4 * zoom}px ${6 * zoom}px`,
                    minWidth: 60 * zoom,
                    background: r === 0 ? "#f1f5f9" : "white",
                    fontWeight: r === 0 ? 600 : 400,
                  }}
                >
                  <input
                    value={cell}
                    onChange={(e) => setCell(r, c, e.target.value)}
                    style={{
                      border: "none",
                      outline: "none",
                      background: "transparent",
                      width: "100%",
                      fontSize: 12 * zoom,
                      fontFamily: "inherit",
                      fontWeight: "inherit",
                    }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InsertCodeEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const { updateElement } = useCanvas();
  const pageId = el.props.pageId as string;
  const code = (el.props.code as string) ?? "";
  const lang = (el.props.language as string) ?? "javascript";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#0f172a",
        borderRadius: 8 * zoom,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          padding: `${4 * zoom}px ${10 * zoom}px`,
          background: "#1e293b",
          fontSize: 10 * zoom,
          color: "#94a3b8",
          fontFamily: "monospace",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        {lang}
      </div>
      <textarea
        value={code}
        onChange={(e) => {
          updateElement(pageId, el.id, { props: { ...el.props, code: e.target.value } });
        }}
        spellCheck={false}
        placeholder="// write code here"
        style={{
          flex: 1,
          background: "transparent",
          border: "none",
          outline: "none",
          resize: "none",
          padding: `${10 * zoom}px`,
          fontSize: 12 * zoom,
          color: "#e2e8f0",
          fontFamily: "monospace",
          lineHeight: 1.6,
          boxSizing: "border-box",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      />
    </div>
  );
}

function InsertEquationEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const { updateElement } = useCanvas();
  const pageId = el.props.pageId as string;
  const latex = (el.props.latex as string) ?? "";
  const [rendered, setRendered] = useState("");
  const [editing, setEditing] = useState(!latex);

  useEffect(() => {
    let cancelled = false;
    if (latex) {
      import("katex").then((katex) => {
        if (cancelled) return;
        try {
          const html = katex.default.renderToString(latex, {
            throwOnError: false,
            displayMode: true,
          });
          setRendered(html);
        } catch {
          setRendered("");
        }
      });
    } else {
      // Clear rendered outside sync effect call — via microtask
      Promise.resolve().then(() => { if (!cancelled) setRendered(""); });
    }
    return () => { cancelled = true; };
  }, [latex]);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#fafaf9",
        border: "1.5px solid #e7e5e4",
        borderRadius: 8 * zoom,
        overflow: "hidden",
      }}
      onDoubleClick={() => setEditing(true)}
    >
      {editing ? (
        <div style={{ padding: `${8 * zoom}px`, flex: 1, display: "flex", flexDirection: "column", gap: 6 * zoom }}>
          <input
            autoFocus
            value={latex}
            onChange={(e) => updateElement(pageId, el.id, { props: { ...el.props, latex: e.target.value } })}
            onBlur={() => setEditing(false)}
            placeholder="E = mc^2"
            style={{
              border: "1px solid #d6d3d1",
              borderRadius: 4 * zoom,
              padding: `${4 * zoom}px ${8 * zoom}px`,
              fontSize: 12 * zoom,
              fontFamily: "monospace",
              outline: "none",
            }}
            onPointerDown={(e) => e.stopPropagation()}
          />
          <div
            dangerouslySetInnerHTML={{ __html: rendered }}
            style={{ fontSize: 16 * zoom, textAlign: "center", padding: `${4 * zoom}px` }}
          />
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: `${8 * zoom}px`,
          }}
        >
          {rendered ? (
            <div
              dangerouslySetInnerHTML={{ __html: rendered }}
              style={{ fontSize: 18 * zoom }}
            />
          ) : (
            <span style={{ fontSize: 12 * zoom, color: "#a8a29e" }}>Double-click to edit</span>
          )}
        </div>
      )}
    </div>
  );
}

function InsertListEl({
  el,
  zoom,
  ordered = false,
  checkable = false,
}: {
  el: CanvasElement;
  zoom: number;
  ordered?: boolean;
  checkable?: boolean;
}) {
  const { updateElement } = useCanvas();
  const pageId = el.props.pageId as string;
  const items = (el.props.items as string[]) ?? [""];
  const checked = (el.props.checked as boolean[]) ?? [];

  function updateItems(next: string[]) {
    updateElement(pageId, el.id, { props: { ...el.props, items: next } });
  }
  function toggleCheck(i: number) {
    const next = [...checked];
    next[i] = !next[i];
    updateElement(pageId, el.id, { props: { ...el.props, checked: next } });
  }

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        padding: `${10 * zoom}px ${14 * zoom}px`,
        background: "white",
        border: "1.5px solid #e2e8f0",
        borderRadius: 8 * zoom,
        boxSizing: "border-box",
        overflow: "auto",
        fontFamily: "system-ui",
        fontSize: 13 * zoom,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {items.map((item, i) => (
        <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8 * zoom, marginBottom: 4 * zoom }}>
          {checkable ? (
            <input
              type="checkbox"
              checked={!!checked[i]}
              onChange={() => toggleCheck(i)}
              style={{ marginTop: 3 * zoom, flexShrink: 0, width: 13 * zoom, height: 13 * zoom }}
            />
          ) : (
            <span style={{ color: "#94a3b8", flexShrink: 0, minWidth: 14 * zoom }}>
              {ordered ? `${i + 1}.` : "•"}
            </span>
          )}
          <input
            value={item}
            onChange={(e) => {
              const next = [...items];
              next[i] = e.target.value;
              updateItems(next);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                const next = [...items];
                next.splice(i + 1, 0, "");
                updateItems(next);
              }
              if (e.key === "Backspace" && !items[i] && items.length > 1) {
                e.preventDefault();
                const next = items.filter((_, idx) => idx !== i);
                updateItems(next);
              }
            }}
            style={{
              flex: 1,
              border: "none",
              outline: "none",
              fontSize: "inherit",
              background: "transparent",
              textDecoration: checkable && checked[i] ? "line-through" : "none",
              color: checkable && checked[i] ? "#94a3b8" : "#0f172a",
            }}
          />
        </div>
      ))}
    </div>
  );
}

function InsertLinkEl({ el, zoom }: { el: CanvasElement; zoom: number }) {
  const meta = el.props.meta as {
    type: string;
    url: string;
    title?: string;
    description?: string;
    image?: string;
    siteName?: string;
    favicon?: string;
    embedUrl?: string;
    videoUrl?: string;
    thumbnail?: string;
  } | undefined;

  if (!meta) {
    return (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12 * zoom, color: "#94a3b8" }}>
        Loading preview…
      </div>
    );
  }

  if (meta.type === "image" && meta.image) {
    return (
      <div style={{ width: "100%", height: "100%", overflow: "hidden", borderRadius: 8 * zoom }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={meta.image} alt={meta.title ?? ""} draggable={false}
          style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }} />
      </div>
    );
  }

  if (meta.type === "video-file" && meta.videoUrl) {
    return (
      <video
        src={meta.videoUrl}
        controls
        style={{ width: "100%", height: "100%", borderRadius: 8 * zoom, background: "#000" }}
        onPointerDown={(e) => e.stopPropagation()}
      />
    );
  }

  if (meta.type === "video" && meta.embedUrl) {
    return (
      <iframe
        src={meta.embedUrl}
        style={{ width: "100%", height: "100%", border: "none", borderRadius: 8 * zoom }}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        title={meta.title ?? "Video"}
      />
    );
  }

  return (
    <a
      href={meta.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "flex",
        flexDirection: meta.image ? "column" : "row",
        width: "100%",
        height: "100%",
        background: "white",
        border: "1.5px solid #e2e8f0",
        borderRadius: 10 * zoom,
        overflow: "hidden",
        textDecoration: "none",
        boxSizing: "border-box",
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {meta.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={meta.image}
          alt=""
          style={{ width: "100%", height: "45%", objectFit: "cover" }}
        />
      )}
      <div style={{ flex: 1, padding: `${10 * zoom}px`, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 * zoom, marginBottom: 4 * zoom }}>
          {meta.favicon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={meta.favicon} alt="" style={{ width: 14 * zoom, height: 14 * zoom }} />
          )}
          <span style={{ fontSize: 10 * zoom, color: "#64748b", fontFamily: "system-ui" }}>
            {meta.siteName}
          </span>
        </div>
        <div style={{ fontSize: 12 * zoom, fontWeight: 600, color: "#0f172a", fontFamily: "system-ui", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
          {meta.title}
        </div>
        {meta.description && (
          <div style={{ fontSize: 11 * zoom, color: "#64748b", marginTop: 3 * zoom, fontFamily: "system-ui", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
            {meta.description}
          </div>
        )}
      </div>
    </a>
  );
}

// ─── Main element frame ───────────────────────────────────────────────────────

interface CanvasElementViewProps {
  el: CanvasElement;
  pageId: string;
  zoom: number;
  isSelected: boolean;
  isDragging?: boolean;
  activeTool: string;
  onMouseDown: (e: React.MouseEvent, elId: string) => void;
  onResizeStart: (e: React.MouseEvent, elId: string, handle: string) => void;
  /** AI proposal: dashed outline, not interactive, waiting for Keep / Discard. */
  preview?: boolean;
}

export function CanvasElementView({
  el,
  zoom,
  isSelected,
  activeTool,
  onMouseDown,
  onResizeStart,
  preview = false,
}: CanvasElementViewProps) {
  const isSelectTool = activeTool === "select" || activeTool === "lasso";

  function renderContent() {
    switch (el.kind) {
      case "sticky": return <StickyNoteEl el={el} zoom={zoom} />;
      case "stroke": return <StrokeSvg el={el} zoom={zoom} interactive={isSelectTool} />;
      case "shape":  return <ShapeEl el={el} zoom={zoom} />;
      case "image":  return <ImageEl el={el} zoom={zoom} />;
      case "file":   return <FileCardEl el={el} zoom={zoom} />;
      case "text":   return <TextEl el={el} zoom={zoom} />;
      case "insert-table":
        return <InsertTableEl el={el} zoom={zoom} />;
      case "insert-code":
        return <InsertCodeEl el={el} zoom={zoom} />;
      case "insert-equation":
        return <InsertEquationEl el={el} zoom={zoom} />;
      case "insert-list":
        return <InsertListEl el={el} zoom={zoom} />;
      case "insert-olist":
        return <InsertListEl el={el} zoom={zoom} ordered />;
      case "insert-checklist":
        return <InsertListEl el={el} zoom={zoom} checkable />;
      case "insert-link":
        return <InsertLinkEl el={el} zoom={zoom} />;
      default: return null;
    }
  }

  const HANDLE_SIZE = 8;
  const handles = ["nw", "ne", "se", "sw", "n", "s", "e", "w"];
  const handlePositions: Record<string, React.CSSProperties> = {
    nw: { top: -HANDLE_SIZE / 2, left: -HANDLE_SIZE / 2, cursor: "nw-resize" },
    ne: { top: -HANDLE_SIZE / 2, right: -HANDLE_SIZE / 2, cursor: "ne-resize" },
    se: { bottom: -HANDLE_SIZE / 2, right: -HANDLE_SIZE / 2, cursor: "se-resize" },
    sw: { bottom: -HANDLE_SIZE / 2, left: -HANDLE_SIZE / 2, cursor: "sw-resize" },
    n:  { top: -HANDLE_SIZE / 2, left: "50%", transform: "translateX(-50%)", cursor: "n-resize" },
    s:  { bottom: -HANDLE_SIZE / 2, left: "50%", transform: "translateX(-50%)", cursor: "s-resize" },
    e:  { right: -HANDLE_SIZE / 2, top: "50%", transform: "translateY(-50%)", cursor: "e-resize" },
    w:  { left: -HANDLE_SIZE / 2, top: "50%", transform: "translateY(-50%)", cursor: "w-resize" },
  };

  return (
    <div
      data-element-id={el.id}
      onPointerDown={(e) => {
        if (isSelectTool) onMouseDown(e, el.id);
      }}
      style={{
        position: "absolute",
        left: el.x * zoom,
        top: el.y * zoom,
        width: el.width * zoom,
        height: el.height * zoom,
        zIndex: el.zIndex + 10,
        cursor: isSelectTool ? "move" : "default",
        // Strokes are hit-tested on their painted path only (see StrokeSvg)
        pointerEvents: !preview && isSelectTool && el.kind !== "stroke" ? "auto" : "none",
        touchAction: isSelectTool ? "none" : undefined,
        outline: preview ? "2px dashed #8b5cf6" : isSelected ? `2px solid #38bdf8` : "none",
        boxShadow: preview ? "0 0 0 4px rgba(139,92,246,0.14)" : undefined,
        outlineOffset: 2,
        boxSizing: "border-box",
        userSelect: isSelectTool ? "none" : undefined,
      }}
    >
      {/* Inputs inside an unselected element ignore the mouse, so the first
          click selects / drags it and a second click edits. */}
      <div
        style={{
          width: "100%",
          height: "100%",
          pointerEvents:
            preview || el.kind === "stroke" ? "none"
            : isSelectTool && (isSelected || el.kind === "image" || el.kind === "shape") ? "auto" : "none",
        }}
      >
        {renderContent()}
      </div>

      {/* Resize handles — only when selected + select tool */}
      {isSelected && isSelectTool &&
        handles.map((h) => (
          <div
            key={h}
            onPointerDown={(e) => {
              e.stopPropagation();
              onResizeStart(e, el.id, h);
            }}
            style={{
              position: "absolute",
              width: HANDLE_SIZE,
              height: HANDLE_SIZE,
              background: "white",
              border: "1.5px solid #38bdf8",
              borderRadius: 2,
              zIndex: 1,
              pointerEvents: "auto",
              touchAction: "none",
              ...handlePositions[h],
            }}
          />
        ))}
    </div>
  );
}
