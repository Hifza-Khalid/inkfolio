"use client";

import { useEffect, useRef } from "react";
import { PageTemplate } from "./page-template";

export interface PageData {
  id: string;
  pageNumber: number;
  template: string;
  content: string | null;
}

interface PageCanvasProps {
  pages: PageData[];
  activePage: number;
  zoom: number;
  onPageVisible?: (pageNumber: number) => void;
}

// A4 dimensions in px at 96 dpi
const PAGE_W = 794;
const PAGE_H = 1123;

export function PageCanvas({ pages, activePage, zoom, onPageVisible }: PageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // Scroll to active page when it changes from the sidebar
  useEffect(() => {
    const el = pageRefs.current.get(activePage);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activePage]);

  // Intersection observer — report which page is most visible
  useEffect(() => {
    if (!onPageVisible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        let best: { pageNum: number; ratio: number } | null = null;
        entries.forEach((entry) => {
          const num = Number(entry.target.getAttribute("data-page-number"));
          if (!best || entry.intersectionRatio > best.ratio) {
            best = { pageNum: num, ratio: entry.intersectionRatio };
          }
        });
        if (best !== null && (best as { pageNum: number; ratio: number }).ratio > 0) {
          onPageVisible((best as { pageNum: number; ratio: number }).pageNum);
        }
      },
      { threshold: [0.1, 0.5, 0.9] }
    );

    pageRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pages, onPageVisible]);

  const scaledW = PAGE_W * zoom;
  const scaledH = PAGE_H * zoom;

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto overflow-x-auto"
      style={{ background: "#1c1c1e" }}
    >
      {/* Inner wrapper centres the pages horizontally */}
      <div
        className="flex flex-col items-center"
        style={{ padding: `${48 * zoom}px ${32 * zoom}px`, gap: `${40 * zoom}px`, minWidth: scaledW + 64 }}
      >
        {pages.map((page) => (
          <PageSheet
            key={page.id}
            page={page}
            zoom={zoom}
            scaledW={scaledW}
            scaledH={scaledH}
            refCallback={(el) => {
              if (el) pageRefs.current.set(page.pageNumber, el);
              else pageRefs.current.delete(page.pageNumber);
            }}
          />
        ))}

        {/* Bottom padding so last page isn't obscured by floating toolbar */}
        <div style={{ height: 96 }} />
      </div>
    </div>
  );
}

function PageSheet({
  page,
  zoom,
  scaledW,
  scaledH,
  refCallback,
}: {
  page: PageData;
  zoom: number;
  scaledW: number;
  scaledH: number;
  refCallback: (el: HTMLDivElement | null) => void;
}) {
  return (
    <div
      ref={refCallback}
      data-page-number={page.pageNumber}
      style={{
        width: scaledW,
        height: scaledH,
        flexShrink: 0,
        position: "relative",
        background: "#ffffff",
        borderRadius: 4 * zoom,
        boxShadow: "0 4px 32px rgba(0,0,0,0.5), 0 1px 4px rgba(0,0,0,0.3)",
        overflow: "hidden",
      }}
    >
      {/* Template background */}
      <PageTemplate template={page.template} scale={zoom} />

      {/* Page number badge */}
      <div
        style={{
          position: "absolute",
          bottom: 20 * zoom,
          left: "50%",
          transform: "translateX(-50%)",
          fontSize: 11 * zoom,
          color: "#94a3b8",
          fontFamily: "system-ui, sans-serif",
          userSelect: "none",
          pointerEvents: "none",
        }}
      >
        {page.pageNumber}
      </div>

      {/* Content placeholder — will be replaced with real editor */}
      {!page.content && (
        <div
          style={{
            position: "absolute",
            top: "45%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            textAlign: "center",
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          <div style={{ fontSize: 13 * zoom, color: "#cbd5e1", fontFamily: "system-ui, sans-serif" }}>
            Start writing…
          </div>
        </div>
      )}
    </div>
  );
}
