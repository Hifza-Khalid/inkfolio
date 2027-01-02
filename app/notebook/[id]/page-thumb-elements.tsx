"use client";

import { useCanvas } from "./canvas-store";
import { StrokeSvg } from "./stroke";

const STICKY_HEX: Record<string, string> = {
  yellow: "#fef08a", pink: "#fbcfe8", blue: "#bfdbfe",
  green: "#bbf7d0", purple: "#ddd6fe", orange: "#fed7aa",
};

/** Miniature, non-interactive render of a page's elements for sidebar thumbnails. */
export function PageThumbElements({ pageId, scale }: { pageId: string; scale: number }) {
  const { getElements } = useCanvas();
  const elements = getElements(pageId);

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {elements.map((el) => {
        const box: React.CSSProperties = {
          position: "absolute",
          left: el.x * scale,
          top: el.y * scale,
          width: el.width * scale,
          height: el.height * scale,
          zIndex: el.zIndex,
        };

        if (el.kind === "stroke") {
          return <div key={el.id} style={box}><StrokeSvg el={el} zoom={scale} /></div>;
        }
        if (el.kind === "image" && typeof el.props.src === "string") {
          return (
            <div key={el.id} style={box}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={el.props.src} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
            </div>
          );
        }
        if (el.kind === "sticky") {
          return <div key={el.id} style={{ ...box, background: STICKY_HEX[el.props.color as string] ?? "#fef08a", borderRadius: 2 }} />;
        }
        if (el.kind === "shape") {
          return (
            <div
              key={el.id}
              style={{
                ...box,
                border: `${Math.max(1, scale * 2)}px solid ${(el.props.stroke as string) ?? "#0ea5e9"}`,
                borderRadius: el.props.shape === "ellipse" ? "50%" : 1,
              }}
            />
          );
        }
        return <div key={el.id} style={{ ...box, background: "#e2e8f0", border: "1px solid #cbd5e1", borderRadius: 1 }} />;
      })}
    </div>
  );
}
