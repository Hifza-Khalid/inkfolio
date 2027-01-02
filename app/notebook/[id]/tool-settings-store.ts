"use client";

/**
 * Per-tool drawing settings (colour, thickness, opacity, eraser mode).
 * A tiny external store persisted to localStorage so each tool remembers its
 * own settings across reloads. Uses useSyncExternalStore so SSR output
 * (defaults) and the first client render agree.
 */

import { useSyncExternalStore } from "react";
import type { InkTool } from "./ink";

export interface InkSettings {
  color: string;
  size: number;
  opacity: number;
}

export interface EraserSettings {
  mode: "stroke" | "pixel";
  size: number;
}

export interface ToolSettings {
  pen: InkSettings;
  pencil: InkSettings;
  highlighter: InkSettings;
  eraser: EraserSettings;
}

export const SIZE_LIMITS: Record<InkTool | "eraser", { min: number; max: number; presets: number[] }> = {
  pen: { min: 1, max: 16, presets: [1.5, 3, 5, 8] },
  pencil: { min: 1, max: 12, presets: [1.5, 2.5, 4, 6] },
  highlighter: { min: 8, max: 40, presets: [12, 18, 26, 36] },
  eraser: { min: 6, max: 80, presets: [10, 20, 36, 56] },
};

const DEFAULTS: ToolSettings = {
  pen: { color: "#1e293b", size: 3, opacity: 1 },
  pencil: { color: "#374151", size: 2.5, opacity: 0.85 },
  highlighter: { color: "#fde047", size: 18, opacity: 0.4 },
  eraser: { mode: "stroke", size: 20 },
};

const KEY = "nb.toolSettings.v1";
const HEX = /^#[0-9a-f]{6}$/i;

let state: ToolSettings = DEFAULTS;
let hydrated = false;
const listeners = new Set<() => void>();

const clamp = (n: unknown, lo: number, hi: number, fb: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb;

function sanitizeInk(tool: InkTool, raw: Partial<InkSettings> | undefined): InkSettings {
  const d = DEFAULTS[tool];
  const lim = SIZE_LIMITS[tool];
  return {
    color: typeof raw?.color === "string" && HEX.test(raw.color) ? raw.color : d.color,
    size: clamp(raw?.size, lim.min, lim.max, d.size),
    opacity: clamp(raw?.opacity, 0.1, 1, d.opacity),
  };
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<ToolSettings> | null;
    if (!raw) return;
    state = {
      pen: sanitizeInk("pen", raw.pen),
      pencil: sanitizeInk("pencil", raw.pencil),
      highlighter: sanitizeInk("highlighter", raw.highlighter),
      eraser: {
        mode: raw.eraser?.mode === "pixel" ? "pixel" : "stroke",
        size: clamp(raw.eraser?.size, SIZE_LIMITS.eraser.min, SIZE_LIMITS.eraser.max, DEFAULTS.eraser.size),
      },
    };
  } catch {
    /* corrupt or unavailable storage: keep defaults */
  }
}

function commit(next: ToolSettings) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

export function updateInk(tool: InkTool, patch: Partial<InkSettings>) {
  commit({ ...state, [tool]: sanitizeInk(tool, { ...state[tool], ...patch }) });
}

export function updateEraser(patch: Partial<EraserSettings>) {
  const next = { ...state.eraser, ...patch };
  commit({
    ...state,
    eraser: {
      mode: next.mode === "pixel" ? "pixel" : "stroke",
      size: clamp(next.size, SIZE_LIMITS.eraser.min, SIZE_LIMITS.eraser.max, DEFAULTS.eraser.size),
    },
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

function getSnapshot() {
  if (!hydrated) {
    hydrated = true;
    load();
  }
  return state;
}

export function useToolSettings(): ToolSettings {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULTS);
}
