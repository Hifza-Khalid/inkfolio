import type { CanvasElement, Proposal } from "@/app/notebook/[id]/canvas-store";
import { PAGE_H, PAGE_W } from "@/lib/notebooks/elements";

export interface PageSummary {
  /** Short text handed to the model. */
  text: string;
  /** e1 -> real element id. The model only ever sees the aliases. */
  aliasToId: Record<string, string>;
  counts: Record<string, number>;
  total: number;
}

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

function describe(el: CanvasElement): string {
  const p = el.props;
  switch (el.kind) {
    case "text": return `text: "${clip(String(p.text ?? ""), 160)}"`;
    case "sticky": return `sticky(${p.color ?? "yellow"}): "${clip(String(p.text ?? ""), 140)}"`;
    case "insert-list": return `bullet list: ${clip(((p.items as string[]) ?? []).join(" · "), 160)}`;
    case "insert-olist": return `numbered list: ${clip(((p.items as string[]) ?? []).join(" · "), 160)}`;
    case "insert-checklist": return `checklist: ${clip(((p.items as string[]) ?? []).join(" · "), 160)}`;
    case "insert-table": {
      const d = (p.data as string[][]) ?? [];
      return `table ${d.length}x${d[0]?.length ?? 0}: ${clip((d[0] ?? []).join(" | "), 80)}${d[1] ? " / " + clip(d[1].join(" | "), 80) : ""}`;
    }
    case "insert-code": return `code(${p.language ?? "text"}): ${clip(String(p.code ?? ""), 140)}`;
    case "insert-equation": return `equation: ${clip(String(p.latex ?? ""), 100)}`;
    case "insert-link": {
      const m = p.meta as { title?: string; url?: string } | undefined;
      return `link: ${clip(m?.title ?? String(p.url ?? ""), 100)}`;
    }
    case "image": return `image: ${clip(String(p.alt ?? "image"), 60)}`;
    case "file": return `file: ${clip(String(p.filename ?? "file"), 60)}`;
    case "shape": return `shape ${p.shape}${p.label ? `: "${clip(String(p.label), 60)}"` : ""}`;
    case "stroke": return "freehand stroke";
  }
}

/** Short, model-friendly description of what is on a page right now. */
export function summarizePage(elements: CanvasElement[], pending?: Proposal | null): PageSummary {
  const counts: Record<string, number> = {};
  for (const e of elements) counts[e.kind] = (counts[e.kind] ?? 0) + 1;

  // Reading order: top to bottom, then left to right. Strokes are counted, not listed.
  const listed = elements
    .filter((e) => e.kind !== "stroke")
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const MAX = 40;
  const aliasToId: Record<string, string> = {};
  const lines = listed.slice(0, MAX).map((e, i) => {
    const alias = `e${i + 1}`;
    aliasToId[alias] = e.id;
    return `${alias} | ${describe(e)} | x${e.x} y${e.y} ${e.width}x${e.height}`;
  });

  const parts: string[] = [`Page size ${PAGE_W}x${PAGE_H}. ${elements.length} element${elements.length === 1 ? "" : "s"}.`];
  if (lines.length) parts.push(lines.join("\n"));
  if (listed.length > MAX) parts.push(`(+${listed.length - MAX} more not shown)`);
  if (counts.stroke) parts.push(`${counts.stroke} freehand stroke${counts.stroke === 1 ? "" : "s"} (handwriting or drawing, not readable as text).`);

  const bottom = elements.reduce((m, e) => Math.max(m, e.y + e.height), 0);
  if (elements.length) parts.push(`Content reaches y=${bottom} of ${PAGE_H}.`);
  if (pending && pending.adds.length) parts.push(`${pending.adds.length} earlier proposed elements are waiting for the user's approval; do not repeat them.`);

  return { text: parts.join("\n"), aliasToId, counts, total: elements.length };
}

export interface Suggestion {
  label: string;
  prompt: string;
  mode: "chat" | "write";
}

/** 3 to 4 suggestion chips that fit what is on the page. */
export function suggestionsFor(summary: PageSummary, hasDocs: boolean): Suggestion[] {
  const c = summary.counts;
  const textual = (c.text ?? 0) + (c.sticky ?? 0) + (c["insert-list"] ?? 0) + (c["insert-olist"] ?? 0) + (c["insert-checklist"] ?? 0);
  const out: Suggestion[] = [];
  const add = (s: Suggestion) => { if (!out.some((o) => o.label === s.label)) out.push(s); };

  if (hasDocs) {
    add({ label: "Summarize document", prompt: "Summarize the attached document. Give the main points with page references.", mode: "chat" });
    add({ label: "Key points to notes", prompt: "Read the attached document and write its key points onto my page as organized notes.", mode: "write" });
  }
  if (c["insert-code"]) add({ label: "Explain code", prompt: "Explain the code on this page step by step.", mode: "chat" });
  if (c["insert-equation"]) add({ label: "Explain equation", prompt: "Explain the equations on this page in plain language.", mode: "chat" });
  if (c["insert-table"]) add({ label: "Analyze table", prompt: "Analyze the table on this page and point out the key takeaways.", mode: "chat" });
  if (textual > 0) {
    add({ label: "Summarize", prompt: "Summarize what is on this page in a few bullet points.", mode: "chat" });
    add({ label: "Make notes", prompt: "Turn what is on this page into clean, structured notes and add them to the page.", mode: "write" });
    add({ label: "Draw diagram", prompt: "Draw a simple diagram that explains the main idea on this page.", mode: "write" });
    add({ label: "Quiz me", prompt: "Write 5 quiz questions about this page as a checklist I can work through.", mode: "write" });
  } else {
    add({ label: "Draw diagram", prompt: "Draw a simple diagram of a topic I pick. Ask me which topic if I haven't said.", mode: "chat" });
    add({ label: "Outline a topic", prompt: "Help me outline a topic. Ask me what it is about.", mode: "chat" });
    add({ label: "Brainstorm ideas", prompt: "Brainstorm 8 ideas about a topic I choose. Ask me the topic first.", mode: "chat" });
  }
  add({ label: "Draw diagram", prompt: "Draw a simple diagram that explains the main idea on this page.", mode: "write" });
  return out.slice(0, 4);
}
