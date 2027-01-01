"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  PenTool,
  Eraser,
  Brush,
  Shapes,
  Undo2,
  Redo2,
  Trash2,
} from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

interface ToolDef {
  icon: Parameters<typeof HugeiconsIcon>[0]["icon"];
  label: string;
  id: string;
}

const TOOLS: ToolDef[] = [
  { id: "pen",    icon: PenTool, label: "Pen" },
  { id: "brush",  icon: Brush,   label: "Brush" },
  { id: "eraser", icon: Eraser,  label: "Eraser" },
  { id: "shapes", icon: Shapes,  label: "Shapes" },
];

interface DrawingToolbarProps {
  visible?: boolean;
}

export function DrawingToolbar({ visible = true }: DrawingToolbarProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center"
      style={{ filter: "drop-shadow(0 8px 24px rgba(0,0,0,0.35))" }}
    >
      {/* Island pill */}
      <div
        className="flex items-center gap-1 rounded-2xl px-3 py-2"
        style={{
          background: "rgba(15,23,42,0.92)",
          backdropFilter: "blur(16px)",
          border: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        {/* Undo / Redo */}
        <ToolButton icon={Undo2} label="Undo" />
        <ToolButton icon={Redo2} label="Redo" />

        <Divider />

        {/* Drawing tools */}
        {TOOLS.map((t) => (
          <ToolButton key={t.id} icon={t.icon} label={t.label} />
        ))}

        <Divider />

        {/* Stroke colour swatch row */}
        <div className="flex items-center gap-1.5 px-1">
          {["#ffffff","#f87171","#60a5fa","#34d399","#fbbf24","#a78bfa"].map((c) => (
            <button
              key={c}
              title={c}
              className="w-4 h-4 rounded-full border-2 border-white/10 hover:scale-110 transition-transform"
              style={{ background: c }}
            />
          ))}
        </div>

        <Divider />

        {/* Stroke width picker */}
        <div className="flex items-center gap-1.5 px-1">
          {[2, 4, 7].map((w) => (
            <button
              key={w}
              title={`${w}px`}
              className="flex items-center justify-center w-6 h-6 rounded hover:bg-white/10 transition-colors"
            >
              <div
                className="rounded-full bg-white"
                style={{ width: w + 8, height: w }}
              />
            </button>
          ))}
        </div>

        <Divider />

        {/* Clear */}
        <ToolButton icon={Trash2} label="Clear page" danger />
      </div>
    </div>
  );
}

function ToolButton({
  icon,
  label,
  danger,
}: {
  icon: ToolDef["icon"];
  label: string;
  danger?: boolean;
}) {
  return (
    <button
      title={label}
      className={cn(
        "w-8 h-8 rounded-xl flex items-center justify-center transition-all",
        "hover:bg-white/10 active:scale-95",
        danger && "hover:bg-red-500/20 text-red-400"
      )}
    >
      <HugeiconsIcon
        icon={icon}
        size={17}
        strokeWidth={1.6}
        color={danger ? "#f87171" : "rgba(255,255,255,0.75)"}
      />
    </button>
  );
}

function Divider() {
  return <div className="w-px h-5 mx-1" style={{ background: "rgba(255,255,255,0.1)" }} />;
}
