import { getStroke } from "perfect-freehand";
import type { CanvasElement } from "./canvas-store";

/** A sampled point: x, y (page units) and pen pressure 0..1. */
export type Pt = [number, number, number];

export type InkTool = "pen" | "pencil" | "highlighter";

export interface InkStyle {
  tool: InkTool;
  color: string;
  size: number;
  opacity: number;
  /** true when pressure was simulated from speed (mouse / touch) */
  sim: boolean;
}

const STROKE_OPTS: Record<InkTool, { thinning: number; smoothing: number; streamline: number }> = {
  pen: { thinning: 0.62, smoothing: 0.5, streamline: 0.45 },
  pencil: { thinning: 0.35, smoothing: 0.4, streamline: 0.3 },
  highlighter: { thinning: 0, smoothing: 0.6, streamline: 0.5 },
};

/** Filled-outline SVG path for a stroke. */
export function outlinePath(points: Pt[], tool: InkTool, size: number, sim: boolean, last = true): string {
  if (points.length === 0) return "";
  const pts = points.length === 1 ? [points[0], [points[0][0] + 0.01, points[0][1], points[0][2]]] : points;
  const outline = getStroke(pts, { size, ...STROKE_OPTS[tool], simulatePressure: sim, last });
  if (outline.length < 2) return "";
  const d: (string | number)[] = ["M", outline[0][0], outline[0][1], "Q"];
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    d.push(x0.toFixed(2), y0.toFixed(2), ((x0 + x1) / 2).toFixed(2), ((y0 + y1) / 2).toFixed(2));
  }
  d.push("Z");
  return d.join(" ");
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Build a persisted stroke element from absolute page-space points. */
export function buildStrokeElement(
  pts: Pt[],
  style: InkStyle,
  pageId: string,
  id: string = crypto.randomUUID(),
  zIndex = 0
): CanvasElement {
  const pad = style.size / 2 + 2;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const x = Math.floor(minX - pad);
  const y = Math.floor(minY - pad);
  const w = Math.max(1, Math.ceil(maxX + pad) - x);
  const h = Math.max(1, Math.ceil(maxY + pad) - y);
  return {
    id,
    kind: "stroke",
    x, y, width: w, height: h, zIndex,
    props: {
      pageId,
      tool: style.tool,
      color: style.color,
      size: style.size,
      opacity: style.opacity,
      sim: style.sim,
      vw: w,
      vh: h,
      // stored relative to the element origin so move / resize just work
      points: pts.map(([px, py, p]) => [r1(px - x), r1(py - y), r2(p)] as Pt),
    },
  };
}

/** Stroke points in absolute page coordinates (accounts for resize). */
export function absPoints(el: CanvasElement): Pt[] {
  const pts = (el.props.points as Pt[] | undefined) ?? [];
  const vw = (el.props.vw as number) || el.width;
  const vh = (el.props.vh as number) || el.height;
  const sx = el.width / vw;
  const sy = el.height / vh;
  return pts.map(([px, py, p]) => [el.x + px * sx, el.y + py * sy, p] as Pt);
}

export function styleOf(el: CanvasElement): InkStyle {
  const p = el.props;
  return {
    tool: ((p.tool as InkTool) ?? "pen"),
    color: (p.color as string) ?? "#111827",
    size: (p.size as number) ?? 3,
    opacity: (p.opacity as number) ?? 1,
    sim: (p.sim as boolean) ?? true,
  };
}

// ─── Geometry ────────────────────────────────────────────────────────────────

function distPtSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function densify(pts: Pt[], step: number): Pt[] {
  if (pts.length === 0) return [];
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0, p0] = pts[i - 1];
    const [x1, y1, p1] = pts[i];
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step);
    for (let k = 1; k < n; k++) {
      const t = k / n;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, p0 + (p1 - p0) * t]);
    }
    out.push(pts[i]);
  }
  return out;
}

/** Ray-casting point-in-polygon. */
export function pointInPolygon(x: number, y: number, poly: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Ids of elements a freehand lasso polygon encloses or touches. */
export function lassoHits(els: CanvasElement[], poly: number[][]): string[] {
  if (poly.length < 3) return [];
  return els
    .filter((el) => {
      if (el.kind === "stroke") return absPoints(el).some(([x, y]) => pointInPolygon(x, y, poly));
      const corners: [number, number][] = [
        [el.x + el.width / 2, el.y + el.height / 2],
        [el.x, el.y], [el.x + el.width, el.y],
        [el.x, el.y + el.height], [el.x + el.width, el.y + el.height],
      ];
      return corners.some(([x, y]) => pointInPolygon(x, y, poly));
    })
    .map((el) => el.id);
}

/**
 * Apply one eraser segment (a → b, radius r) to a page's elements.
 * "stroke" mode removes every stroke the eraser touches.
 * "pixel" mode cuts out only the touched part and splits the stroke in two.
 * Returns null when nothing changed.
 */
export function eraseAt(
  els: CanvasElement[],
  a: { x: number; y: number },
  b: { x: number; y: number },
  r: number,
  mode: "stroke" | "pixel",
  pageId: string
): CanvasElement[] | null {
  let changed = false;
  const out: CanvasElement[] = [];

  for (const el of els) {
    if (el.kind !== "stroke") { out.push(el); continue; }

    const style = styleOf(el);
    const reach = r + style.size / 2;
    if (
      el.x > Math.max(a.x, b.x) + reach || el.x + el.width < Math.min(a.x, b.x) - reach ||
      el.y > Math.max(a.y, b.y) + reach || el.y + el.height < Math.min(a.y, b.y) - reach
    ) { out.push(el); continue; }

    const pts = densify(absPoints(el), 3);
    const hit = pts.map(([x, y]) => distPtSeg(x, y, a.x, a.y, b.x, b.y) <= reach);
    if (!hit.some(Boolean)) { out.push(el); continue; }

    changed = true;
    if (mode === "stroke") continue;

    const runs: Pt[][] = [];
    let cur: Pt[] = [];
    pts.forEach((p, i) => {
      if (hit[i]) {
        if (cur.length > 1) runs.push(cur);
        cur = [];
      } else cur.push(p);
    });
    if (cur.length > 1) runs.push(cur);

    runs.forEach((run, i) =>
      out.push(buildStrokeElement(run, style, pageId, i === 0 ? el.id : crypto.randomUUID(), el.zIndex))
    );
  }
  return changed ? out : null;
}
