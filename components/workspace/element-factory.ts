import type { CanvasElement } from "@/app/notebook/[id]/canvas-store";
import type { ElementChanges, ElementSpec } from "@/lib/notebooks/elements";
import { parseMarkdown, stripInline, type Block } from "./markdown";

/**
 * Turns agent output (Markdown or tool-call specs) into notebook elements.
 *
 * A Draft is an element that has a size and content but no position yet;
 * placement.ts finds free space for it, then materialize() makes it real.
 */
export interface Draft {
  kind: CanvasElement["kind"];
  props: Record<string, unknown>;
  /** Preferred width and the height it needs at that width. */
  width: number;
  height: number;
  minWidth: number;
  /** Height needed at another width (text wraps, tables do not). */
  measure: (width: number) => number;
  /** Diagram hint: position relative to the diagram, used for grouping. */
  pos?: { x: number; y: number; w: number; h: number };
}

const TEXT_STYLES = {
  title: { size: 26, bold: true },
  heading: { size: 19, bold: true },
  body: { size: 14, bold: false },
  small: { size: 12, bold: false },
} as const;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const CONTENT_W = 722; // page width minus margins

/** Rough wrapped-line count for proportional text. */
function wrappedLines(text: string, width: number, fontSize: number) {
  const perLine = Math.max(4, Math.floor(width / (fontSize * 0.54)));
  return text.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / perLine)), 0);
}

// ─── Draft builders ───────────────────────────────────────────────────────────

function textDraft(text: string, style: keyof typeof TEXT_STYLES = "body", fontSize?: number): Draft {
  const s = TEXT_STYLES[style];
  const size = fontSize ?? s.size;
  const measure = (w: number) => Math.round(wrappedLines(text, w - 16, size) * size * 1.45 + 22);
  const width = style === "title" || style === "heading" ? CONTENT_W : 460;
  return {
    kind: "text",
    props: { text, fontSize: size, color: "#1e293b", bold: s.bold },
    width,
    minWidth: 200,
    height: measure(width),
    measure,
  };
}

const STICKY_HEX_ALLOWED = new Set(["yellow", "pink", "blue", "green", "purple", "orange"]);

function stickyDraft(text: string, color = "yellow"): Draft {
  const measure = (w: number) => clamp(Math.round(wrappedLines(text, w - 30, 13) * 13 * 1.5 + 34), 110, 360);
  return {
    kind: "sticky",
    props: { text, color: STICKY_HEX_ALLOWED.has(color) ? color : "yellow" },
    width: 220,
    minWidth: 160,
    height: measure(220),
    measure,
  };
}

function listDraft(style: "bullet" | "numbered" | "checklist", items: string[], checked: boolean[] = []): Draft {
  const clean = items.map(stripInline);
  const measure = (w: number) =>
    Math.round(clean.reduce((n, it) => n + wrappedLines(it, w - 70, 13) * 13 * 1.35 + 6, 0) + 26);
  const kind = style === "numbered" ? "insert-olist" : style === "checklist" ? "insert-checklist" : "insert-list";
  return {
    kind,
    props: { items: clean, checked: clean.map((_, i) => Boolean(checked[i])) },
    width: 460,
    minWidth: 220,
    height: measure(460),
    measure,
  };
}

function tableDraft(rows: string[][]): Draft {
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const data = rows.map((r) => Array.from({ length: cols }, (_, c) => stripInline(r[c] ?? "")));
  const colW = Array.from({ length: cols }, (_, c) =>
    clamp(Math.max(...data.map((r) => r[c].length)) * 7 + 22, 70, 200)
  );
  const width = clamp(colW.reduce((a, b) => a + b, 0) + 2, 160, CONTENT_W);
  const height = data.length * 30 + 8;
  return {
    kind: "insert-table",
    props: { rows: data.length, cols, data },
    width,
    minWidth: Math.min(width, cols * 70),
    height,
    measure: () => height,
  };
}

function codeDraft(code: string, language = ""): Draft {
  const lines = code.split("\n").length;
  const height = clamp(Math.round(lines * 19.5 + 50), 90, 560);
  const longest = Math.max(...code.split("\n").map((l) => l.length));
  const width = clamp(Math.round(longest * 7.4 + 30), 300, CONTENT_W);
  return {
    kind: "insert-code",
    props: { code, language: language || "text" },
    width,
    minWidth: 260,
    height,
    measure: () => height,
  };
}

function equationDraft(latex: string): Draft {
  const tall = /\\(frac|sum|int|prod|sqrt|begin)/.test(latex);
  const height = tall ? 120 : 90;
  return {
    kind: "insert-equation",
    props: { latex },
    width: clamp(latex.length * 11 + 80, 240, 560),
    minWidth: 200,
    height,
    measure: () => height,
  };
}

function shapeDraft(spec: Extract<ElementSpec, { type: "shape" }>): Draft {
  const isLine = spec.shape === "line" || spec.shape === "arrow";
  const dir = spec.direction ?? "right";
  const props: Record<string, unknown> = {
    shape: spec.shape,
    stroke: "#0ea5e9",
    fill: spec.label ? "#f0f9ff" : "transparent",
    strokeWidth: 2,
    label: spec.label,
  };
  if (isLine) {
    if (["right", "left", "down", "up"].includes(dir)) props.dir = dir;
    props.flipX = dir.endsWith("left");
    props.flipY = dir.startsWith("up");
  }
  const w = spec.width ?? (isLine ? (dir === "up" || dir === "down" ? 16 : 90) : 160);
  const h = spec.height ?? (isLine ? (dir === "up" || dir === "down" ? 60 : 16) : 80);
  const draft: Draft = { kind: "shape", props, width: w, height: h, minWidth: Math.min(w, 24), measure: () => h };
  return draft;
}

export function specToDraft(spec: ElementSpec): Draft {
  let d: Draft;
  switch (spec.type) {
    case "text": d = textDraft(stripInline(spec.text), spec.style ?? "body"); break;
    case "sticky": d = stickyDraft(stripInline(spec.text), spec.color); break;
    case "list": d = listDraft(spec.style, spec.items, spec.checked); break;
    case "table": d = tableDraft(spec.rows); break;
    case "code": d = codeDraft(spec.code, spec.language); break;
    case "equation": d = equationDraft(spec.latex); break;
    case "shape": d = shapeDraft(spec); break;
  }
  // Explicit size from the agent wins for content that scrolls (table, code) or is a shape
  if (spec.type !== "text" && spec.type !== "sticky" && spec.type !== "list") {
    if (spec.width) d.width = spec.width;
    if (spec.height) { const h = spec.height; d.height = h; d.measure = () => h; }
  }
  if (spec.x !== undefined && spec.y !== undefined) {
    d.pos = { x: spec.x, y: spec.y, w: d.width, h: d.height };
  }
  return d;
}

function blockToDraft(b: Block): Draft | null {
  switch (b.type) {
    case "heading": return textDraft(stripInline(b.text), b.level === 1 ? "title" : "heading", b.level >= 3 ? 16 : undefined);
    case "paragraph": return b.text ? textDraft(stripInline(b.text).slice(0, 4000)) : null;
    case "list": return b.items.length ? listDraft(b.style, b.items.slice(0, 40), b.checked) : null;
    case "table": return b.rows.length ? tableDraft(b.rows.slice(0, 30).map((r) => r.slice(0, 8))) : null;
    case "code": return b.code.trim() ? codeDraft(b.code.slice(0, 6000), b.language) : null;
    case "equation": return equationDraft(b.latex.slice(0, 500));
    case "quote": return stickyDraft(stripInline(b.text).slice(0, 600));
  }
}

/** Convert Markdown into drafts: text, list, table, code and equation elements. */
export function markdownToDrafts(md: string): Draft[] {
  return parseMarkdown(md).map(blockToDraft).filter((d): d is Draft => d !== null);
}

/** Make one element from a draft at a position. */
export function materialize(draft: Draft, pageId: string, x: number, y: number, width: number, height: number): CanvasElement {
  return {
    id: crypto.randomUUID(),
    kind: draft.kind,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    zIndex: 0, // the store puts new elements on top when they are kept
    props: { ...draft.props, pageId },
  };
}

// ─── update_element ───────────────────────────────────────────────────────────

/** Build a full patch (merged props) for an existing element, or null if nothing applies. */
export function changesToPatch(el: CanvasElement, c: ElementChanges): Partial<CanvasElement> | null {
  const props = { ...el.props };
  let touched = false;

  if (c.text !== undefined && (el.kind === "text" || el.kind === "sticky")) {
    props.text = stripInline(c.text);
    touched = true;
  }
  if (c.items && el.kind.startsWith("insert-") && ["insert-list", "insert-olist", "insert-checklist"].includes(el.kind)) {
    props.items = c.items.map(stripInline);
    props.checked = c.items.map((_, i) => Boolean(c.checked?.[i]));
    touched = true;
  }
  if (c.rows && el.kind === "insert-table") {
    const cols = Math.max(1, ...c.rows.map((r) => r.length));
    props.data = c.rows.map((r) => Array.from({ length: cols }, (_, k) => stripInline(r[k] ?? "")));
    props.rows = c.rows.length;
    props.cols = cols;
    touched = true;
  }
  if (c.code !== undefined && el.kind === "insert-code") { props.code = c.code; touched = true; }
  if (c.language !== undefined && el.kind === "insert-code") { props.language = c.language; touched = true; }
  if (c.latex !== undefined && el.kind === "insert-equation") { props.latex = c.latex; touched = true; }
  if (c.color !== undefined && el.kind === "sticky") { props.color = c.color; touched = true; }

  const patch: Partial<CanvasElement> = touched ? { props } : {};
  for (const k of ["x", "y", "width", "height"] as const) {
    if (c[k] !== undefined) { patch[k] = Math.round(c[k]!); touched = true; }
  }
  return touched ? patch : null;
}

/** Apply update_element changes to a spec that was added earlier in the same run. */
export function mergeSpec(spec: ElementSpec, c: ElementChanges): ElementSpec {
  const next = { ...spec } as Record<string, unknown>;
  const allowed: Record<string, string[]> = {
    text: ["text"], sticky: ["text", "color"], list: ["items", "checked"], table: ["rows"],
    code: ["code", "language"], equation: ["latex"], shape: [],
  };
  for (const k of allowed[spec.type] ?? []) {
    const v = (c as Record<string, unknown>)[k];
    if (v !== undefined) next[k] = v;
  }
  for (const k of ["x", "y", "width", "height"] as const) if (c[k] !== undefined) next[k] = c[k];
  return next as ElementSpec;
}
