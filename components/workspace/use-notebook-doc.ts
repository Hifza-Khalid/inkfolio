"use client";

import { useCanvas } from "@/app/notebook/[id]/canvas-store";

/**
 * The notebook document as the agent sees it: the elements of one page, plus
 * `update`, which applies any change as a single undo step, and the pending
 * AI proposal (outlined preview waiting for Keep / Discard).
 */
export function useNotebookDoc(pageId: string) {
  const c = useCanvas();
  return {
    notebookId: c.notebookId,
    /** Elements on the page right now (re-read on every render). */
    elements: c.getElements(pageId),
    getElements: c.getElements,
    update: c.update,
    ensureLoaded: c.ensureLoaded,
    proposal: c.proposal,
    setProposal: c.setProposal,
  };
}
