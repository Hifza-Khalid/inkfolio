/**
 * Small Markdown block parser shared by the chat renderer (agent-markdown.tsx)
 * and the element factory, so what you read in chat is what gets placed.
 */

export type Block =
  | { type: "heading"; level: number; text: string; raw: string }
  | { type: "paragraph"; text: string; raw: string }
  | { type: "list"; style: "bullet" | "numbered" | "checklist"; items: string[]; checked: boolean[]; raw: string }
  | { type: "table"; rows: string[][]; raw: string }
  | { type: "code"; language: string; code: string; raw: string }
  | { type: "equation"; latex: string; raw: string }
  | { type: "quote"; text: string; raw: string };

const BULLET = /^\s*[-*+]\s+(?:\[([ xX])\]\s+)?(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
}

const isTableLine = (l: string) => l.includes("|") && l.trim().length > 1;

function startsBlock(line: string, next?: string) {
  const t = line.trim();
  return (
    /^```/.test(t) || /^\$\$/.test(t) || /^#{1,6}\s/.test(t) || BULLET.test(line) ||
    NUMBERED.test(line) || t.startsWith(">") || /^(-{3,}|\*{3,}|_{3,})$/.test(t) ||
    (isTableLine(line) && next !== undefined && SEPARATOR.test(next))
  );
}

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { i++; continue; }

    // Fenced code (an unclosed fence, e.g. while streaming, runs to the end)
    const fence = t.match(/^```\s*([\w+#.-]*)/);
    if (fence) {
      const start = i++;
      const code: string[] = [];
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push({ type: "code", language: fence[1] ?? "", code: code.join("\n"), raw: lines.slice(start, i).join("\n") });
      continue;
    }

    // $$ equation $$ (single line or multi-line)
    if (t.startsWith("$$")) {
      const start = i;
      let body = t.slice(2);
      if (body.includes("$$")) {
        body = body.slice(0, body.indexOf("$$"));
        i++;
      } else {
        const acc = [body];
        i++;
        while (i < lines.length && !lines[i].includes("$$")) acc.push(lines[i++]);
        if (i < lines.length) acc.push(lines[i++].split("$$")[0]);
        body = acc.join("\n");
      }
      const latex = body.trim();
      if (latex) blocks.push({ type: "equation", latex, raw: lines.slice(start, i).join("\n") });
      continue;
    }

    const h = t.match(/^(#{1,6})\s+(.*?)\s*#*$/);
    if (h) {
      blocks.push({ type: "heading", level: h[1].length, text: h[2], raw: line });
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { i++; continue; }

    if (isTableLine(line) && i + 1 < lines.length && SEPARATOR.test(lines[i + 1])) {
      const start = i;
      const rows = [splitRow(lines[i])];
      i += 2;
      while (i < lines.length && isTableLine(lines[i])) rows.push(splitRow(lines[i++]));
      const cols = Math.max(...rows.map((r) => r.length));
      blocks.push({
        type: "table",
        rows: rows.map((r) => Array.from({ length: cols }, (_, c) => r[c] ?? "")),
        raw: lines.slice(start, i).join("\n"),
      });
      continue;
    }

    if (t.startsWith(">")) {
      const start = i;
      const q: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) q.push(lines[i++].trim().replace(/^>\s?/, ""));
      blocks.push({ type: "quote", text: q.join(" "), raw: lines.slice(start, i).join("\n") });
      continue;
    }

    if (BULLET.test(line) || NUMBERED.test(line)) {
      const start = i;
      const numbered = NUMBERED.test(line) && !BULLET.test(line);
      const items: string[] = [];
      const checked: boolean[] = [];
      let anyCheck = false;
      while (i < lines.length) {
        const b = lines[i].match(BULLET);
        const n = lines[i].match(NUMBERED);
        if (numbered ? n : b) {
          if (numbered) { items.push(n![1]); checked.push(false); }
          else {
            if (b![1] !== undefined) anyCheck = true;
            items.push(b![2]);
            checked.push(b![1] === "x" || b![1] === "X");
          }
          i++;
        } else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) {
          // continuation / nested line: fold into the previous item
          items[items.length - 1] += " " + lines[i].trim().replace(/^[-*+]\s+/, "");
          i++;
        } else break;
      }
      blocks.push({
        type: "list",
        style: numbered ? "numbered" : anyCheck ? "checklist" : "bullet",
        items,
        checked,
        raw: lines.slice(start, i).join("\n"),
      });
      continue;
    }

    // Paragraph: consecutive plain lines
    const start = i;
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !(para.length && startsBlock(lines[i], lines[i + 1]))) {
      para.push(lines[i++].trim());
    }
    blocks.push({ type: "paragraph", text: para.join(" "), raw: lines.slice(start, i).join("\n") });
  }

  return blocks;
}

/** Plain text for elements that have no rich formatting (removes **, *, `, links). */
export function stripInline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)[^)]*\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}
