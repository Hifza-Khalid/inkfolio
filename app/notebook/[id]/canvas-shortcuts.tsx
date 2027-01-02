"use client";

import { useEffect, useRef } from "react";
import { useCanvas, type ToolId } from "./canvas-store";

const TOOL_KEYS: Record<string, ToolId> = {
  v: "select",
  p: "pen",
  b: "pencil",
  h: "highlighter",
  e: "eraser",
  l: "lasso",
  t: "text",
  n: "sticky",
  s: "shape-rect",
};

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

/** Single global keyboard handler, scoped to the page currently in view. */
export function CanvasShortcuts({ activePageId }: { activePageId: string }) {
  const {
    activeTool, setActiveTool, selectedIds, setSelectedIds,
    undo, redo, copyElements, pasteElements, deleteElements,
  } = useCanvas();

  // Tool to restore when Space is released
  const toolBeforeSpace = useRef<ToolId | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isTyping(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.code === "Space" && !mod) {
        e.preventDefault(); // don't scroll the page
        if (toolBeforeSpace.current === null && activeTool !== "hand") {
          toolBeforeSpace.current = activeTool;
          setActiveTool("hand");
        }
        return;
      }

      if (mod) {
        if (key === "z") {
          e.preventDefault();
          if (e.shiftKey) redo(activePageId);
          else undo(activePageId);
        } else if (key === "y") {
          e.preventDefault();
          redo(activePageId);
        } else if (key === "c" && selectedIds.length > 0) {
          e.preventDefault();
          copyElements(activePageId);
        } else if (key === "v") {
          e.preventDefault();
          pasteElements(activePageId);
        } else if (key === "d" && selectedIds.length > 0) {
          e.preventDefault();
          copyElements(activePageId);
          pasteElements(activePageId);
        }
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectedIds.length > 0) {
        e.preventDefault();
        deleteElements(activePageId, selectedIds);
        setSelectedIds([]);
        return;
      }

      if (e.key === "Escape") {
        setSelectedIds([]);
        setActiveTool("select");
        return;
      }

      if (!e.altKey && !e.shiftKey && TOOL_KEYS[key]) {
        setActiveTool(TOOL_KEYS[key]);
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code === "Space" && toolBeforeSpace.current !== null) {
        setActiveTool(toolBeforeSpace.current);
        toolBeforeSpace.current = null;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    activePageId, activeTool, selectedIds, setActiveTool, setSelectedIds,
    undo, redo, copyElements, pasteElements, deleteElements,
  ]);

  return null;
}
