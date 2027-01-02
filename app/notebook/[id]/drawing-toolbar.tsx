"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Undo2, Redo2 } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { useCanvas, type ToolId } from "./canvas-store";
import { ToolArt, type ArtTool } from "./tool-art";
import { outlinePath, type InkTool, type Pt } from "./ink";
import {
  SIZE_LIMITS,
  updateEraser,
  updateInk,
  useToolSettings,
  type ToolSettings,
} from "./tool-settings-store";

/**
 * Pencil-case tool tray. Dark by default to match the workspace; add
 * `class="light"` or `data-theme="light"` on an ancestor for the light palette.
 */
const TRAY_CSS = `
.nb-tray{
  --tray-bg:linear-gradient(180deg,#2b2d33 0%,#1b1c20 100%);
  --tray-edge:rgba(255,255,255,.10);
  --tray-stitch:rgba(255,255,255,.22);
  --tray-shadow:0 18px 40px rgba(0,0,0,.55),0 2px 0 rgba(255,255,255,.06) inset;
  --ink:#e4e4e7; --ink-muted:#8b8b95;
  --pop-bg:rgba(24,24,28,.97); --pop-border:rgba(255,255,255,.12);
  --chip:rgba(255,255,255,.06); --chip-hover:rgba(255,255,255,.13);
  --chip-on:rgba(56,189,248,.22); --accent:#38bdf8;
  --paper:#ffffff;
}
html.light .nb-tray,[data-theme="light"] .nb-tray{
  --tray-bg:linear-gradient(180deg,#f7f3ea 0%,#e6dfcf 100%);
  --tray-edge:rgba(0,0,0,.12);
  --tray-stitch:rgba(90,70,40,.35);
  --tray-shadow:0 16px 34px rgba(60,40,10,.28),0 2px 0 rgba(255,255,255,.7) inset;
  --ink:#27272a; --ink-muted:#71717a;
  --pop-bg:rgba(255,255,255,.98); --pop-border:rgba(0,0,0,.12);
  --chip:rgba(0,0,0,.05); --chip-hover:rgba(0,0,0,.10);
  --chip-on:rgba(14,165,233,.18); --accent:#0284c7;
}
.nb-tray .nb-scroll{scrollbar-width:none}
.nb-tray .nb-scroll::-webkit-scrollbar{display:none}
`;

const INK_PRESETS = ["#1e293b", "#ef4444", "#f97316", "#eab308", "#22c55e", "#0ea5e9", "#6366f1", "#a855f7", "#ec4899", "#ffffff"];
const HIGHLIGHT_PRESETS = ["#fde047", "#86efac", "#7dd3fc", "#f9a8d4", "#fdba74", "#c4b5fd", "#fca5a5", "#5eead4"];

const TRAY_TOOLS: { id: ArtTool; label: string; key: string }[] = [
  { id: "pen", label: "Pen", key: "P" },
  { id: "pencil", label: "Pencil", key: "B" },
  { id: "highlighter", label: "Highlighter", key: "H" },
  { id: "eraser", label: "Eraser", key: "E" },
  { id: "lasso", label: "Lasso", key: "L" },
];

const SHAPES: { id: ToolId; label: string; path: React.ReactNode }[] = [
  { id: "shape-rect", label: "Rectangle", path: <rect x="4" y="6" width="16" height="12" rx="2" /> },
  { id: "shape-ellipse", label: "Ellipse", path: <ellipse cx="12" cy="12" rx="8" ry="6" /> },
  { id: "shape-line", label: "Line", path: <path d="M5 19 L19 5" /> },
  { id: "shape-arrow", label: "Arrow", path: <path d="M5 19 L19 5 M10 5 H19 V14" /> },
];

const STICKY = ["yellow", "pink", "blue", "green", "purple", "orange"] as const;
const STICKY_HEX: Record<string, string> = {
  yellow: "#fde047", pink: "#f9a8d4", blue: "#93c5fd",
  green: "#86efac", purple: "#c4b5fd", orange: "#fdba74",
};

const isInk = (t: string): t is InkTool => t === "pen" || t === "pencil" || t === "highlighter";

export function DrawingToolbar({ activePageId, visible = true }: { activePageId: string; visible?: boolean }) {
  const {
    activeTool, setActiveTool, stickyColor, setStickyColor,
    canUndo, canRedo, undo, redo,
  } = useCanvas();
  const settings = useToolSettings();
  const rootRef = useRef<HTMLDivElement>(null);
  const [openTool, setOpenTool] = useState<ArtTool | null>(null);

  // The popover only shows while its tool is still the active one
  const popoverTool = openTool && openTool === activeTool ? openTool : null;

  // Esc closes the popover first (capture phase so the global Esc doesn't also fire)
  useEffect(() => {
    if (!popoverTool) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpenTool(null);
      }
    }
    function onDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpenTool(null);
    }
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [popoverTool]);

  if (!visible) return null;

  function onToolClick(tool: ArtTool) {
    if (activeTool === tool) {
      // Clicking the lifted tool again opens its settings
      setOpenTool(tool !== "lasso" && openTool !== tool ? tool : null);
    } else {
      setActiveTool(tool);
      setOpenTool(null);
    }
  }

  function colorOf(tool: ArtTool): string {
    return isInk(tool) ? settings[tool].color : "#94a3b8";
  }

  return (
    <div
      className="nb-tray absolute inset-x-0 bottom-0 z-40 flex justify-center pointer-events-none"
      style={{ paddingBottom: "max(8px, env(safe-area-inset-bottom))" }}
    >
      <style>{TRAY_CSS}</style>

      <div ref={rootRef} className="relative pointer-events-auto max-w-[calc(100%-12px)]">
        {popoverTool && <ToolPopover tool={popoverTool} settings={settings} />}

        {/* The case */}
        <div
          className="relative rounded-[22px]"
          style={{ background: "var(--tray-bg)", border: "1px solid var(--tray-edge)", boxShadow: "var(--tray-shadow)" }}
        >
          <div className="nb-scroll overflow-x-auto overscroll-x-contain rounded-[22px]">
            <div className="relative flex w-max items-end gap-1 px-3 sm:gap-2 sm:px-4 h-[84px] pt-6 sm:h-[104px] sm:pt-8">
              {/* Undo / redo */}
              <div className="mb-4 flex shrink-0 items-center gap-0.5 self-end">
                <TrayIconButton label="Undo (⌘Z)" disabled={!canUndo(activePageId)} onClick={() => undo(activePageId)}>
                  <HugeiconsIcon icon={Undo2} size={16} strokeWidth={1.8} color="currentColor" />
                </TrayIconButton>
                <TrayIconButton label="Redo (⇧⌘Z)" disabled={!canRedo(activePageId)} onClick={() => redo(activePageId)}>
                  <HugeiconsIcon icon={Redo2} size={16} strokeWidth={1.8} color="currentColor" />
                </TrayIconButton>
              </div>

              <Divider />

              {/* Tools sitting in the case */}
              {TRAY_TOOLS.map((t) => {
                const selected = activeTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onToolClick(t.id)}
                    aria-label={`${t.label} (${t.key})`}
                    aria-pressed={selected}
                    aria-haspopup={t.id !== "lasso" ? "dialog" : undefined}
                    aria-expanded={popoverTool === t.id}
                    title={`${t.label} (${t.key})${selected && t.id !== "lasso" ? " · click for settings" : ""}`}
                    className={cn(
                      "relative shrink-0 w-7 sm:w-9 origin-bottom outline-none touch-manipulation",
                      "transition-transform duration-200 ease-out motion-reduce:transition-none",
                      "focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-md",
                      selected ? "-translate-y-[18px] -rotate-[5deg]" : "translate-y-0 hover:-translate-y-2"
                    )}
                    style={{
                      filter: selected
                        ? "drop-shadow(0 10px 8px rgba(0,0,0,.45))"
                        : "drop-shadow(0 3px 3px rgba(0,0,0,.4))",
                    }}
                  >
                    <ToolArt tool={t.id} color={colorOf(t.id)} className="block w-full h-auto" />
                  </button>
                );
              })}

              <Divider />

              {/* Shapes */}
              <div className="mb-4 flex shrink-0 items-center gap-0.5 self-end">
                {SHAPES.map((s) => (
                  <TrayIconButton
                    key={s.id}
                    label={s.label}
                    active={activeTool === s.id}
                    onClick={() => setActiveTool(s.id)}
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      {s.path}
                    </svg>
                  </TrayIconButton>
                ))}
              </div>

              <Divider />

              {/* Sticky note colours */}
              <div className="mb-[18px] flex shrink-0 items-center gap-1.5 self-end pr-1">
                {STICKY.map((c) => {
                  const on = activeTool === "sticky" && stickyColor === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Sticky note, ${c}`}
                      aria-pressed={on}
                      title={`Sticky note · ${c}`}
                      onClick={() => { setStickyColor(c); setActiveTool("sticky"); }}
                      className={cn(
                        "h-5 w-5 rounded-[5px] border transition-transform motion-reduce:transition-none hover:scale-110 outline-none",
                        "focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                        on ? "ring-2 ring-[var(--accent)] scale-110" : ""
                      )}
                      style={{
                        background: STICKY_HEX[c],
                        borderColor: "rgba(0,0,0,.25)",
                        boxShadow: "0 2px 3px rgba(0,0,0,.35)",
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Front lip of the case: tools slide into this pocket */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-6 rounded-b-[22px]"
            style={{
              background: "linear-gradient(180deg,transparent 0%,color-mix(in srgb,var(--tray-edge) 40%,transparent) 100%)",
            }}
          >
            <div
              className="absolute inset-x-4 bottom-2 border-t-2 border-dashed"
              style={{ borderColor: "var(--tray-stitch)" }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Small pieces ─────────────────────────────────────────────────────────────

function Divider() {
  return <div className="mb-4 h-8 w-px shrink-0 self-end" style={{ background: "var(--tray-edge)" }} />;
}

function TrayIconButton({
  label, children, onClick, active, disabled,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg outline-none touch-manipulation",
        "transition-colors motion-reduce:transition-none disabled:opacity-30 disabled:cursor-not-allowed",
        "focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      )}
      style={{
        color: active ? "var(--accent)" : "var(--ink)",
        background: active ? "var(--chip-on)" : "transparent",
      }}
      onMouseEnter={(e) => { if (!active && !disabled) e.currentTarget.style.background = "var(--chip-hover)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = active ? "var(--chip-on)" : "transparent"; }}
    >
      {children}
    </button>
  );
}

// ─── Settings popover ─────────────────────────────────────────────────────────

function ToolPopover({ tool, settings }: { tool: ArtTool; settings: ToolSettings }) {
  return (
    <div
      role="dialog"
      aria-label={`${tool} settings`}
      className="absolute bottom-full left-1/2 mb-3 -translate-x-1/2 rounded-2xl p-3 animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none"
      style={{
        width: "min(320px, calc(100vw - 16px))",
        background: "var(--pop-bg)",
        border: "1px solid var(--pop-border)",
        boxShadow: "0 18px 44px rgba(0,0,0,.5)",
        backdropFilter: "blur(14px)",
        color: "var(--ink)",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      {isInk(tool) ? <InkPanel tool={tool} settings={settings} /> : <EraserPanel settings={settings} />}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-1.5 mt-3 text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
      {children}
    </div>
  );
}

function InkPanel({ tool, settings }: { tool: InkTool; settings: ToolSettings }) {
  const s = settings[tool];
  const limits = SIZE_LIMITS[tool];
  const presets = tool === "highlighter" ? HIGHLIGHT_PRESETS : INK_PRESETS;

  // Wavy sample line with a pressure bulge so the preview shows the real stroke feel
  const previewD = useMemo(() => {
    const pts: Pt[] = Array.from({ length: 36 }, (_, i) => {
      const t = i / 35;
      return [14 + t * 232, 24 + Math.sin(t * Math.PI * 2) * 8, 0.25 + 0.75 * Math.sin(t * Math.PI)] as Pt;
    });
    return outlinePath(pts, tool, s.size, false);
  }, [tool, s.size]);

  return (
    <>
      <div className="rounded-xl" style={{ background: "var(--paper)" }}>
        <svg viewBox="0 0 260 48" className="block w-full" aria-label="Stroke preview" role="img">
          <path
            d={previewD}
            fill={s.color}
            fillOpacity={s.opacity}
            filter={tool === "pencil" ? "url(#nb-pencil-grain)" : undefined}
          />
        </svg>
      </div>

      <SectionLabel>Colour</SectionLabel>
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Colour ${c}`}
            aria-pressed={s.color.toLowerCase() === c}
            onClick={() => updateInk(tool, { color: c })}
            className={cn(
              "h-6 w-6 rounded-full border outline-none transition-transform motion-reduce:transition-none hover:scale-110",
              "focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
              s.color.toLowerCase() === c && "ring-2 ring-[var(--accent)] ring-offset-1"
            )}
            style={{ background: c, borderColor: "rgba(128,128,128,.5)" }}
          />
        ))}
        <label
          className="relative flex h-6 cursor-pointer items-center gap-1 rounded-full px-2 text-[11px]"
          style={{ background: "var(--chip)" }}
          title="Custom colour"
        >
          <span
            className="h-3.5 w-3.5 rounded-full border"
            style={{ background: "conic-gradient(red,yellow,lime,cyan,blue,magenta,red)", borderColor: "rgba(128,128,128,.5)" }}
          />
          Custom
          <input
            type="color"
            value={s.color}
            onChange={(e) => updateInk(tool, { color: e.target.value })}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label="Custom colour"
          />
        </label>
      </div>

      <SectionLabel>Thickness</SectionLabel>
      <div className="flex items-center gap-1.5">
        {limits.presets.map((size) => {
          const on = Math.abs(s.size - size) < 0.01;
          return (
            <button
              key={size}
              type="button"
              aria-label={`Thickness ${size}`}
              aria-pressed={on}
              onClick={() => updateInk(tool, { size })}
              className="flex h-9 flex-1 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{ background: on ? "var(--chip-on)" : "var(--chip)" }}
            >
              <span
                className="block rounded-full"
                style={{
                  width: 28,
                  height: Math.min(size, 22),
                  background: s.color,
                  opacity: tool === "highlighter" ? Math.max(0.5, s.opacity) : 1,
                  boxShadow: "0 0 0 1px rgba(128,128,128,.45)",
                }}
              />
            </button>
          );
        })}
      </div>
      <input
        type="range"
        min={limits.min}
        max={limits.max}
        step={0.5}
        value={s.size}
        onChange={(e) => updateInk(tool, { size: Number(e.target.value) })}
        aria-label="Thickness"
        className="mt-2 w-full"
        style={{ accentColor: "var(--accent)" }}
      />

      {tool === "highlighter" && (
        <>
          <SectionLabel>Opacity · {Math.round(s.opacity * 100)}%</SectionLabel>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={s.opacity}
            onChange={(e) => updateInk(tool, { opacity: Number(e.target.value) })}
            aria-label="Highlighter opacity"
            className="w-full"
            style={{ accentColor: "var(--accent)" }}
          />
        </>
      )}
    </>
  );
}

function EraserPanel({ settings }: { settings: ToolSettings }) {
  const e = settings.eraser;
  const limits = SIZE_LIMITS.eraser;
  const modes: { id: "stroke" | "pixel"; label: string; hint: string }[] = [
    { id: "stroke", label: "Stroke", hint: "Removes a whole stroke" },
    { id: "pixel", label: "Pixel", hint: "Erases only what you touch" },
  ];
  return (
    <>
      <SectionLabel>Mode</SectionLabel>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Eraser mode">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={e.mode === m.id}
            onClick={() => updateEraser({ mode: m.id })}
            className="rounded-lg px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            style={{ background: e.mode === m.id ? "var(--chip-on)" : "var(--chip)" }}
          >
            <div className="text-xs font-semibold">{m.label}</div>
            <div className="text-[10px]" style={{ color: "var(--ink-muted)" }}>{m.hint}</div>
          </button>
        ))}
      </div>

      <SectionLabel>Size</SectionLabel>
      <div className="flex items-center gap-1.5">
        {limits.presets.map((size) => {
          const on = e.size === size;
          return (
            <button
              key={size}
              type="button"
              aria-label={`Eraser size ${size}`}
              aria-pressed={on}
              onClick={() => updateEraser({ size })}
              className="flex h-10 flex-1 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{ background: on ? "var(--chip-on)" : "var(--chip)" }}
            >
              <span
                className="block rounded-full border"
                style={{ width: Math.min(size, 34) * 0.7 + 4, height: Math.min(size, 34) * 0.7 + 4, borderColor: "var(--ink-muted)" }}
              />
            </button>
          );
        })}
      </div>
      <input
        type="range"
        min={limits.min}
        max={limits.max}
        step={1}
        value={e.size}
        onChange={(ev) => updateEraser({ size: Number(ev.target.value) })}
        aria-label="Eraser size"
        className="mt-2 w-full"
        style={{ accentColor: "var(--accent)" }}
      />
    </>
  );
}
