import type { CanvasElement } from "@/app/notebook/[id]/canvas-store";
import { PAGE_H, PAGE_W } from "@/lib/notebooks/elements";
import { materialize, type Draft } from "./element-factory";

export interface Rect { x: number; y: number; w: number; h: number }

const MARGIN = 36; // keep clear of the page edge
const GAP = 14;    // breathing room between elements
const STEP = 8;    // scan resolution

export const rectOf = (e: Pick<CanvasElement, "x" | "y" | "width" | "height">): Rect => ({
  x: e.x, y: e.y, w: e.width, h: e.height,
});

/** True when the rectangles overlap or are closer than `gap`. */
export function overlaps(a: Rect, b: Rect, gap = GAP) {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}

/**
 * Scan the page top to bottom, left to right, for the first spot where a
 * w x h box fits without touching any occupied rectangle.
 */
export function findFreeSpot(occupied: Rect[], w: number, h: number, fromY = MARGIN): { x: number; y: number } | null {
  if (w > PAGE_W - MARGIN * 2 || h > PAGE_H - MARGIN * 2) return null;
  const maxX = PAGE_W - MARGIN - w;
  const maxY = PAGE_H - MARGIN - h;
  for (let y = Math.max(MARGIN, fromY); y <= maxY; y += STEP) {
    // Only rectangles whose vertical band touches this row can block it
    const row = occupied.filter((o) => o.y < y + h + GAP && o.y + o.h + GAP > y);
    for (let x = MARGIN; x <= maxX; x += STEP) {
      const box = { x, y, w, h };
      if (!row.some((o) => overlaps(box, o))) return { x, y };
    }
  }
  return null;
}

export interface PlaceResult {
  placed: CanvasElement[];
  /** Drafts that did not fit on this page. */
  overflow: Draft[];
}

/**
 * Place drafts into free space, in reading order. Normal blocks flow
 * top to bottom and may shrink to fit; drafts with a diagram position hint are
 * kept together as one unit with their relative layout.
 */
export function placeDrafts(drafts: Draft[], occupiedIn: Rect[], pageId: string): PlaceResult {
  const occupied = [...occupiedIn];
  const placed: CanvasElement[] = [];
  const overflow: Draft[] = [];
  const grouped = drafts.filter((d) => d.pos);
  let groupDone = false;
  let cursorY = MARGIN;

  for (const d of drafts) {
    if (d.pos) {
      if (groupDone) continue;
      groupDone = true;
      const res = placeGroup(grouped, occupied, pageId, cursorY);
      if (res) {
        placed.push(...res);
        res.forEach((e) => occupied.push(rectOf(e)));
      } else {
        overflow.push(...grouped);
      }
      continue;
    }

    // Try the preferred width first, then narrower ones down to the minimum
    const widths = [...new Set([d.width, 560, 440, 340, d.minWidth])]
      .filter((w) => w <= d.width && w >= d.minWidth)
      .sort((a, b) => b - a);
    let done = false;
    for (const w of widths) {
      const h = d.measure(w);
      const spot = findFreeSpot(occupied, w, h, cursorY);
      if (spot) {
        const el = materialize(d, pageId, spot.x, spot.y, w, h);
        placed.push(el);
        occupied.push(rectOf(el));
        cursorY = spot.y; // later blocks never jump above earlier ones
        done = true;
        break;
      }
    }
    if (!done) overflow.push(d);
  }
  return { placed, overflow };
}

function placeGroup(group: Draft[], occupied: Rect[], pageId: string, fromY: number): CanvasElement[] | null {
  const minX = Math.min(...group.map((d) => d.pos!.x));
  const minY = Math.min(...group.map((d) => d.pos!.y));
  const bw = Math.max(...group.map((d) => d.pos!.x + d.pos!.w)) - minX;
  const bh = Math.max(...group.map((d) => d.pos!.y + d.pos!.h)) - minY;
  const fit = Math.min(1, (PAGE_W - MARGIN * 2) / bw, (PAGE_H - MARGIN * 2) / bh);

  // Try full size, then smaller, so a diagram still fits beside other content
  for (const k of [1, 0.8, 0.62, 0.48]) {
    const s = fit * k;
    const w = Math.ceil(bw * s);
    const h = Math.ceil(bh * s);
    const spot = findFreeSpot(occupied, w, h, fromY) ?? findFreeSpot(occupied, w, h);
    if (spot) {
      return group.map((d) =>
        materialize(
          d, pageId,
          spot.x + (d.pos!.x - minX) * s,
          spot.y + (d.pos!.y - minY) * s,
          Math.max(2, d.pos!.w * s),
          Math.max(2, d.pos!.h * s)
        )
      );
    }
  }
  return null;
}
