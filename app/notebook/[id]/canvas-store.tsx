"use client";

/**
 * CanvasStore: all canvas state shared by the header, sidebar and pages.
 * - elements per page, tool selection, selection
 * - undo / redo, copy / paste
 * - debounced autosave ("Saving…" / "Saved")
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

// ─── Types ───────────────────────────────────────────────────────────────────

export type ToolId =
  | "select"
  | "hand"
  | "lasso"
  | "text"
  | "sticky"
  | "shape-rect"
  | "shape-ellipse"
  | "shape-line"
  | "shape-arrow"
  | "pen"
  | "pencil"
  | "highlighter"
  | "eraser"
  | "image"
  | "file";

export interface CanvasElement {
  id: string;
  kind:
    | "sticky"
    | "stroke"
    | "shape"
    | "image"
    | "file"
    | "text"
    | "insert-table"
    | "insert-link"
    | "insert-code"
    | "insert-equation"
    | "insert-list"
    | "insert-olist"
    | "insert-checklist";
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  props: Record<string, unknown>;
}

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * Elements proposed by the AI agent. They are drawn as an outlined preview and
 * only enter the document (as one undo step) when the user presses Keep.
 */
export interface Proposal {
  /** Page the adds / updates belong to. */
  pageId: string;
  adds: CanvasElement[];
  /** Patches for existing elements, keyed by element id. */
  updates: Record<string, Partial<CanvasElement>>;
  /** Content for pages that do not exist yet; created on Keep. */
  newPages: { title?: string; elements: CanvasElement[] }[];
}

// ─── Context shape ────────────────────────────────────────────────────────────

interface CanvasCtx {
  notebookId: string;
  activeTool: ToolId;
  setActiveTool: (t: ToolId) => void;
  stickyColor: string;
  setStickyColor: (c: string) => void;
  getElements: (pageId: string) => CanvasElement[];
  addElement: (pageId: string, el: CanvasElement) => void;
  updateElement: (
    pageId: string,
    id: string,
    patch: Partial<CanvasElement>,
    opts?: { history?: boolean }
  ) => void;
  updateMany: (pageId: string, patches: Record<string, Partial<CanvasElement>>) => void;
  /** Push one undo step before a continuous gesture (drag / resize). */
  beginChange: (pageId: string) => void;
  deleteElements: (pageId: string, ids: string[]) => void;
  /** Apply any change to a page as ONE undo step. */
  update: (pageId: string, fn: (els: CanvasElement[]) => CanvasElement[]) => void;
  isLoaded: (pageId: string) => boolean;
  /** Mark a brand-new page as loaded (empty) so it is not fetched and then overwritten. */
  ensureLoaded: (pageId: string) => void;
  proposal: Proposal | null;
  setProposal: (p: Proposal | null) => void;
  /** Replace a page's elements without an undo step (call beginChange first). */
  mutateElements: (pageId: string, els: CanvasElement[]) => void;
  setElements: (pageId: string, els: CanvasElement[]) => void;
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  canUndo: (pageId: string) => boolean;
  canRedo: (pageId: string) => boolean;
  undo: (pageId: string) => void;
  redo: (pageId: string) => void;
  copyElements: (pageId: string) => void;
  pasteElements: (pageId: string) => void;
  saveStatus: SaveStatus;
}

const CanvasContext = createContext<CanvasCtx | null>(null);

export function useCanvas() {
  const ctx = useContext(CanvasContext);
  if (!ctx) throw new Error("useCanvas must be used inside CanvasProvider");
  return ctx;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

interface ProviderProps {
  notebookId: string;
  children: React.ReactNode;
}

const MAX_UNDO = 50;
const AUTOSAVE_DEBOUNCE_MS = 1000;

export function CanvasProvider({ notebookId, children }: ProviderProps) {
  const [activeTool, setActiveTool] = useState<ToolId>("select");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [stickyColor, setStickyColor] = useState("yellow");
  const [proposal, setProposal] = useState<Proposal | null>(null);

  // Mutable data lives in refs so handlers never read stale closures.
  const elementsRef = useRef<Record<string, CanvasElement[]>>({});
  const undoStack = useRef<Record<string, CanvasElement[][]>>({});
  const redoStack = useRef<Record<string, CanvasElement[][]>>({});
  const clipboard = useRef<CanvasElement[]>([]);
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const dirtyPages = useRef<Set<string>>(new Set());
  const loadedPages = useRef<Set<string>>(new Set());
  // Last element objects the server has, so saves only send what changed
  const savedRefs = useRef<Record<string, Map<string, CanvasElement>>>({});
  const typingOpen = useRef<Record<string, boolean>>({});
  const notebookIdRef = useRef(notebookId);
  const selectedIdsRef = useRef<string[]>([]);

  useEffect(() => {
    notebookIdRef.current = notebookId;
    selectedIdsRef.current = selectedIds;
  });

  const [, forceUpdate] = useState(0);
  const rerender = () => forceUpdate((n) => n + 1);

  // ── Helpers ────────────────────────────────────────────────────────────────

  function getElements(pageId: string): CanvasElement[] {
    return elementsRef.current[pageId] ?? [];
  }

  function pushUndo(pageId: string, snapshot: CanvasElement[]) {
    if (!undoStack.current[pageId]) undoStack.current[pageId] = [];
    undoStack.current[pageId].push(snapshot.map((e) => ({ ...e, props: { ...e.props } })));
    if (undoStack.current[pageId].length > MAX_UNDO) undoStack.current[pageId].shift();
    redoStack.current[pageId] = [];
  }

  /** Only elements changed since the last successful save, plus every id on the page. */
  function buildPayload(pageId: string) {
    const els = elementsRef.current[pageId] ?? [];
    const saved = savedRefs.current[pageId];
    return {
      elements: els.filter((e) => saved?.get(e.id) !== e),
      ids: els.map((e) => e.id),
    };
  }

  async function doSave(pageId: string) {
    const payload = buildPayload(pageId);
    try {
      const res = await fetch(`/api/notebooks/${notebookIdRef.current}/pages/${pageId}/elements`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const keep = new Set(payload.ids);
        const map = new Map(savedRefs.current[pageId] ?? []);
        map.forEach((_v, k) => { if (!keep.has(k)) map.delete(k); });
        payload.elements.forEach((e) => map.set(e.id, e));
        savedRefs.current[pageId] = map;
        dirtyPages.current.delete(pageId);
        if (dirtyPages.current.size === 0) setSaveStatus("saved");
      } else {
        setSaveStatus("error");
      }
    } catch {
      setSaveStatus("error");
    }
  }

  function scheduleSave(pageId: string) {
    if (!loadedPages.current.has(pageId)) return; // never overwrite the DB before load
    dirtyPages.current.add(pageId);
    setSaveStatus("saving");
    if (saveTimers.current[pageId]) clearTimeout(saveTimers.current[pageId]);
    saveTimers.current[pageId] = setTimeout(() => void doSave(pageId), AUTOSAVE_DEBOUNCE_MS);
  }

  // Flush unsaved pages when the tab is hidden or closed.
  useEffect(() => {
    function flush() {
      dirtyPages.current.forEach((pageId) => {
        void fetch(`/api/notebooks/${notebookIdRef.current}/pages/${pageId}/elements`, {
          method: "PATCH",
          keepalive: true,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(buildPayload(pageId)),
        });
      });
    }
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  // ── Element mutations ─────────────────────────────────────────────────────

  function setElements(pageId: string, els: CanvasElement[]) {
    elementsRef.current[pageId] = els;
    savedRefs.current[pageId] = new Map(els.map((e) => [e.id, e]));
    loadedPages.current.add(pageId);
    rerender();
  }

  function addElement(pageId: string, el: CanvasElement) {
    const prev = elementsRef.current[pageId] ?? [];
    pushUndo(pageId, prev);
    const top = prev.reduce((m, e) => Math.max(m, e.zIndex), 0);
    elementsRef.current[pageId] = [...prev, { ...el, zIndex: top + 1 }];
    rerender();
    scheduleSave(pageId);
  }

  function updateElement(
    pageId: string,
    id: string,
    patch: Partial<CanvasElement>,
    opts?: { history?: boolean }
  ) {
    const prev = elementsRef.current[pageId] ?? [];
    // Content edits (typing) share one undo step per 1s burst.
    if (opts?.history !== false && !typingOpen.current[pageId]) {
      pushUndo(pageId, prev);
      typingOpen.current[pageId] = true;
      setTimeout(() => { typingOpen.current[pageId] = false; }, 1000);
    }
    elementsRef.current[pageId] = prev.map((e) => (e.id === id ? { ...e, ...patch } : e));
    rerender();
    scheduleSave(pageId);
  }

  function updateMany(pageId: string, patches: Record<string, Partial<CanvasElement>>) {
    const prev = elementsRef.current[pageId] ?? [];
    elementsRef.current[pageId] = prev.map((e) => (patches[e.id] ? { ...e, ...patches[e.id] } : e));
    rerender();
    scheduleSave(pageId);
  }

  function update(pageId: string, fn: (els: CanvasElement[]) => CanvasElement[]) {
    const prev = elementsRef.current[pageId] ?? [];
    pushUndo(pageId, prev);
    // New elements (no zIndex yet) go on top, in order
    let top = prev.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const next = fn(prev).map((e) => (e.zIndex > 0 || prev.some((p) => p.id === e.id) ? e : { ...e, zIndex: ++top }));
    elementsRef.current[pageId] = next;
    typingOpen.current[pageId] = false;
    rerender();
    scheduleSave(pageId);
  }

  function isLoaded(pageId: string) {
    return loadedPages.current.has(pageId);
  }

  function ensureLoaded(pageId: string) {
    if (loadedPages.current.has(pageId)) return;
    elementsRef.current[pageId] = [];
    savedRefs.current[pageId] = new Map();
    loadedPages.current.add(pageId);
  }

  function mutateElements(pageId: string, els: CanvasElement[]) {
    elementsRef.current[pageId] = els;
    rerender();
    scheduleSave(pageId);
  }

  function beginChange(pageId: string) {
    pushUndo(pageId, elementsRef.current[pageId] ?? []);
  }

  function deleteElements(pageId: string, ids: string[]) {
    const prev = elementsRef.current[pageId] ?? [];
    pushUndo(pageId, prev);
    elementsRef.current[pageId] = prev.filter((e) => !ids.includes(e.id));
    rerender();
    scheduleSave(pageId);
  }

  // ── Undo / Redo ────────────────────────────────────────────────────────────

  function canUndo(pageId: string) {
    return (undoStack.current[pageId]?.length ?? 0) > 0;
  }

  function canRedo(pageId: string) {
    return (redoStack.current[pageId]?.length ?? 0) > 0;
  }

  function undo(pageId: string) {
    const stack = undoStack.current[pageId];
    if (!stack?.length) return;
    const snapshot = stack.pop()!;
    if (!redoStack.current[pageId]) redoStack.current[pageId] = [];
    redoStack.current[pageId].push(elementsRef.current[pageId] ?? []);
    elementsRef.current[pageId] = snapshot;
    typingOpen.current[pageId] = false;
    rerender();
    scheduleSave(pageId);
  }

  function redo(pageId: string) {
    const stack = redoStack.current[pageId];
    if (!stack?.length) return;
    const snapshot = stack.pop()!;
    if (!undoStack.current[pageId]) undoStack.current[pageId] = [];
    undoStack.current[pageId].push(elementsRef.current[pageId] ?? []);
    elementsRef.current[pageId] = snapshot;
    typingOpen.current[pageId] = false;
    rerender();
    scheduleSave(pageId);
  }

  // ── Copy / Paste ────────────────────────────────────────────────────────────

  function copyElements(pageId: string) {
    const els = elementsRef.current[pageId] ?? [];
    clipboard.current = els
      .filter((e) => selectedIdsRef.current.includes(e.id))
      .map((e) => ({ ...e, props: { ...e.props } }));
  }

  function pasteElements(pageId: string) {
    if (!clipboard.current.length) return;
    const prev = elementsRef.current[pageId] ?? [];
    const top = prev.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const pasted = clipboard.current.map((e, i) => ({
      ...e,
      id: crypto.randomUUID(),
      x: e.x + 20,
      y: e.y + 20,
      zIndex: top + 1 + i,
      props: { ...e.props, pageId },
    }));
    pushUndo(pageId, prev);
    elementsRef.current[pageId] = [...prev, ...pasted];
    setSelectedIds(pasted.map((e) => e.id));
    rerender();
    scheduleSave(pageId);
    clipboard.current = pasted; // repeated pastes keep cascading
  }

  const ctx: CanvasCtx = {
    notebookId,
    activeTool,
    setActiveTool,
    stickyColor,
    setStickyColor,
    getElements,
    addElement,
    updateElement,
    updateMany,
    beginChange,
    deleteElements,
    update,
    isLoaded,
    ensureLoaded,
    proposal,
    setProposal,
    mutateElements,
    setElements,
    selectedIds,
    setSelectedIds,
    canUndo,
    canRedo,
    undo,
    redo,
    copyElements,
    pasteElements,
    saveStatus,
  };

  return <CanvasContext.Provider value={ctx}>{children}</CanvasContext.Provider>;
}
