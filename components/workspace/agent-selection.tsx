"use client";

import { useEffect, useState, type RefObject } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { CornerDownRight, Plus, StickyNote } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

export interface ReplySelection {
  /** Exactly what the user highlighted. */
  plain: string;
  /** Markdown of the blocks the highlight covers, so tables, lists and code keep their shape. */
  markdown: string;
  x: number;
  y: number;
  below: boolean;
}

/** How much of `node` the range covers, 0..1. */
function coverage(range: Range, node: Element): number {
  const whole = document.createRange();
  whole.selectNodeContents(node);
  const total = whole.toString().length || 1;
  const part = range.cloneRange();
  if (part.compareBoundaryPoints(Range.START_TO_START, whole) < 0) part.setStart(whole.startContainer, whole.startOffset);
  if (part.compareBoundaryPoints(Range.END_TO_END, whole) > 0) part.setEnd(whole.endContainer, whole.endOffset);
  return Math.min(1, part.toString().length / total);
}

/** Tracks text selected inside an agent reply (anything under `[data-agent-reply]`). */
export function useReplySelection(container: RefObject<HTMLElement | null>) {
  const [sel, setSel] = useState<ReplySelection | null>(null);

  useEffect(() => {
    function read() {
      const s = window.getSelection();
      const root = container.current;
      if (!s || s.isCollapsed || !s.rangeCount || !root) return setSel(null);

      const range = s.getRangeAt(0);
      const anchor = range.commonAncestorContainer;
      const el = anchor instanceof Element ? anchor : anchor.parentElement;
      // Selection must sit inside one agent reply
      if (!el || !root.contains(el) || !el.closest("[data-agent-reply]")) return setSel(null);

      const plain = s.toString().trim();
      if (plain.length < 2) return setSel(null);

      const reply = el.closest("[data-agent-reply]")!;
      const hit = [...reply.querySelectorAll<HTMLElement>("[data-raw]")].filter((n) => range.intersectsNode(n));
      const picked = hit.filter((n) => coverage(range, n) >= (hit.length === 1 ? 0.8 : 0.5));
      const markdown = picked.length ? picked.map((n) => n.dataset.raw ?? "").join("\n\n") : plain;

      const r = range.getBoundingClientRect();
      if (!r.width && !r.height) return setSel(null);
      const below = r.top < 64;
      setSel({
        plain,
        markdown,
        x: Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150),
        y: below ? r.bottom + 8 : r.top - 8,
        below,
      });
    }

    const onChange = () => requestAnimationFrame(read);
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, [container]);

  return { selection: sel, clear: () => { window.getSelection()?.removeAllRanges(); setSel(null); } };
}

export function SelectionPopover({
  selection,
  onAdd,
  onSticky,
  onFollowUp,
}: {
  selection: ReplySelection;
  onAdd: () => void;
  onSticky: () => void;
  onFollowUp: () => void;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Selected text actions"
      // Keep the text selected while a button is pressed
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.preventDefault()}
      className="fixed z-[70] flex items-center gap-0.5 rounded-xl border border-white/10 bg-zinc-900/95 p-1 shadow-2xl backdrop-blur"
      style={{
        left: selection.x,
        top: selection.y,
        transform: selection.below ? "translate(-50%, 0)" : "translate(-50%, -100%)",
      }}
    >
      <Button variant="ghost" size="sm" className="text-zinc-200" onClick={onAdd}>
        <HugeiconsIcon icon={Plus} size={13} strokeWidth={2} /> Add selection
      </Button>
      <Button variant="ghost" size="sm" className="text-zinc-200" onClick={onSticky}>
        <HugeiconsIcon icon={StickyNote} size={13} strokeWidth={1.8} /> Add as sticky
      </Button>
      <Button variant="ghost" size="sm" className="text-zinc-200" onClick={onFollowUp}>
        <HugeiconsIcon icon={CornerDownRight} size={13} strokeWidth={1.8} /> Ask follow-up
      </Button>
    </div>
  );
}
