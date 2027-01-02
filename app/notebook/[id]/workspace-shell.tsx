"use client";

import { useCallback, useState } from "react";
import { WorkspaceHeader } from "./workspace-header";
import { PageSidebar } from "./page-sidebar";
import { PageCanvas, type PageData } from "./page-canvas";
import { DrawingToolbar } from "./drawing-toolbar";
import { CanvasProvider } from "./canvas-store";
import { CanvasShortcuts } from "./canvas-shortcuts";

interface WorkspaceShellProps {
  notebookId: string;
  notebookTitle: string;
  initialPages: PageData[];
}

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.0;
const ZOOM_STEP = 0.1;
const DEFAULT_ZOOM = 0.85;

export function WorkspaceShell({
  notebookId,
  notebookTitle,
  initialPages,
}: WorkspaceShellProps) {
  const [pages, setPages] = useState<PageData[]>(initialPages);
  const [activePage, setActivePage] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);

  function zoomIn() {
    setZoom((z) => Math.min(MAX_ZOOM, parseFloat((z + ZOOM_STEP).toFixed(2))));
  }
  function zoomOut() {
    setZoom((z) => Math.max(MIN_ZOOM, parseFloat((z - ZOOM_STEP).toFixed(2))));
  }

  async function addPage() {
    const lastPage = pages[pages.length - 1];
    const res = await fetch(`/api/notebooks/${notebookId}/pages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ insertAfterPageNumber: lastPage?.pageNumber ?? 0 }),
    });
    if (res.ok) {
      const page: PageData = await res.json();
      setPages((prev) => [...prev, page]);
      setActivePage(page.pageNumber);
    }
  }

  const handlePageAdded = useCallback((page: PageData) => {
    setPages((prev) => {
      const updated = [...prev];
      const insertIdx = updated.findIndex((p) => p.pageNumber >= page.pageNumber);
      if (insertIdx === -1) {
        updated.push(page);
      } else {
        updated.splice(insertIdx, 0, page);
        for (let i = insertIdx + 1; i < updated.length; i++) {
          if (updated[i].id !== page.id) updated[i] = { ...updated[i], pageNumber: updated[i].pageNumber + 1 };
        }
      }
      return updated;
    });
    setActivePage(page.pageNumber);
  }, []);

  const handlePageDeleted = useCallback((pageId: string) => {
    setPages((prev) => {
      const without = prev.filter((p) => p.id !== pageId);
      return without.map((p, i) => ({ ...p, pageNumber: i + 1 }));
    });
    setActivePage((prev) => Math.max(1, prev - 1));
  }, []);

  const handlePageDuplicated = useCallback((page: PageData) => {
    setPages((prev) => {
      const updated = [...prev];
      const insertIdx = updated.findIndex((p) => p.pageNumber >= page.pageNumber);
      if (insertIdx === -1) {
        updated.push(page);
      } else {
        updated.splice(insertIdx, 0, page);
        for (let i = insertIdx + 1; i < updated.length; i++) {
          if (updated[i].id !== page.id) updated[i] = { ...updated[i], pageNumber: updated[i].pageNumber + 1 };
        }
      }
      return updated;
    });
    setActivePage(page.pageNumber);
  }, []);

  const handleTemplateChange = useCallback((pageId: string, template: string) => {
    setPages((prev) => prev.map((p) => p.id === pageId ? { ...p, template } : p));
  }, []);

  const handlePageVisible = useCallback((pageNumber: number) => {
    setActivePage(pageNumber);
  }, []);

  // Derive activePageId from activePage number
  const activePageId = pages.find((p) => p.pageNumber === activePage)?.id ?? pages[0]?.id ?? "";

  return (
    <CanvasProvider notebookId={notebookId}>
      <CanvasShortcuts activePageId={activePageId} />
      <div
        className="flex flex-col h-screen overflow-hidden"
        style={{ background: "#0d0d0f", color: "#e4e4e7" }}
      >
        {/* Header */}
        <WorkspaceHeader
          notebookTitle={notebookTitle}
          notebookId={notebookId}
          sidebarOpen={sidebarOpen}
          zoom={zoom}
          pageCount={pages.length}
          activePageId={activePageId}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onAddPage={addPage}
        />

        {/* Body: sidebar + canvas */}
        <div className="flex flex-1 overflow-hidden">
          <PageSidebar
            open={sidebarOpen}
            notebookId={notebookId}
            pages={pages}
            activePage={activePage}
            onPageSelect={setActivePage}
            onPageAdded={handlePageAdded}
            onPageDeleted={handlePageDeleted}
            onPageDuplicated={handlePageDuplicated}
            onTemplateChange={handleTemplateChange}
          />

          <PageCanvas
            pages={pages}
            activePage={activePage}
            zoom={zoom}
            onPageVisible={handlePageVisible}
          />
        </div>

        {/* Floating drawing toolbar */}
        <DrawingToolbar activePageId={activePageId} />
      </div>
    </CanvasProvider>
  );
}
