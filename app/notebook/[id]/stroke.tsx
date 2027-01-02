"use client";

import { useMemo } from "react";
import type { CanvasElement } from "./canvas-store";
import { outlinePath, type InkTool, type Pt } from "./ink";

/** Shared SVG filter for the textured pencil. Render once per document. */
export function InkDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden focusable="false">
      <defs>
        <filter id="nb-pencil-grain" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3" result="noise" />
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3 0 0 0 -0.6"
            result="grain"
          />
          <feComposite in="SourceGraphic" in2="grain" operator="in" />
        </filter>
      </defs>
    </svg>
  );
}

/** Renders a saved stroke element. Scales with element size (resize) and zoom. */
export function StrokeSvg({ el, zoom, interactive = false }: { el: CanvasElement; zoom: number; interactive?: boolean }) {
  const points = el.props.points as Pt[] | undefined;
  const tool = ((el.props.tool as InkTool) ?? "pen");
  const size = (el.props.size as number) ?? 3;
  const sim = (el.props.sim as boolean) ?? true;
  const d = useMemo(
    () => (points ? outlinePath(points, tool, size, sim) : ""),
    [points, tool, size, sim]
  );

  const vw = (el.props.vw as number) || el.width;
  const vh = (el.props.vh as number) || el.height;
  const color = (el.props.color as string) ?? "#111827";
  const opacity = (el.props.opacity as number) ?? 1;

  return (
    <svg
      width={el.width * zoom}
      height={el.height * zoom}
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="none"
      style={{ display: "block", overflow: "visible", pointerEvents: "none" }}
    >
      <path
        d={d}
        fill={color}
        fillOpacity={opacity}
        filter={tool === "pencil" ? "url(#nb-pencil-grain)" : undefined}
        style={{ pointerEvents: interactive ? "visiblePainted" : "none" }}
      />
    </svg>
  );
}
