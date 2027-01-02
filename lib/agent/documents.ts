import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import mammoth from "mammoth";

export const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOC_PAGES = 400;
const MAX_TOTAL_CHARS = 1_500_000;
const EXTRACT_TIMEOUT_MS = 25_000;

export class DocumentError extends Error {}

type Kind = "pdf" | "docx" | "text";

function detectKind(name: string, buf: Buffer): Kind {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "doc") {
    throw new DocumentError("Legacy .doc files are not supported. Save the file as .docx or PDF and upload it again.");
  }
  if (ext === "pdf") {
    if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") throw new DocumentError("This file is not a valid PDF.");
    return "pdf";
  }
  if (ext === "docx") {
    if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new DocumentError("This file is not a valid .docx document.");
    return "docx";
  }
  if (["txt", "md", "markdown"].includes(ext)) {
    if (buf.subarray(0, 2000).includes(0)) throw new DocumentError("This does not look like a text file.");
    return "text";
  }
  throw new DocumentError("Unsupported file type. Upload a PDF, DOCX, TXT or MD file.");
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DocumentError(message)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;
const clean = (s: string) =>
  s.replace(CONTROL, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

/** Split plain text into pseudo-pages of about 2,500 characters at paragraph breaks. */
function paginate(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const para of text.split(/\n{2,}/)) {
    if (cur && cur.length + para.length > 2500) {
      out.push(cur.trim());
      cur = "";
    }
    // A single huge paragraph: hard-split it
    if (para.length > 3000) {
      for (let i = 0; i < para.length; i += 2500) out.push(para.slice(i, i + 2500).trim());
    } else {
      cur += (cur ? "\n\n" : "") + para;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Extract the text of an uploaded file, page by page. Done once, at upload. */
export async function extractPages(name: string, buf: Buffer): Promise<{ pages: string[]; mime: string }> {
  const kind = detectKind(name, buf);
  let pages: string[];
  let mime: string;

  if (kind === "pdf") {
    mime = "application/pdf";
    try {
      const result = await withTimeout(
        (async () => {
          const pdf = await getDocumentProxy(new Uint8Array(buf));
          if (pdf.numPages > MAX_DOC_PAGES) {
            throw new DocumentError(`This PDF has ${pdf.numPages} pages. The limit is ${MAX_DOC_PAGES}.`);
          }
          return extractText(pdf, { mergePages: false });
        })(),
        EXTRACT_TIMEOUT_MS,
        "Reading this PDF took too long. Try a smaller or simpler file."
      );
      pages = (result.text as string[]).map(clean);
    } catch (e) {
      if (e instanceof DocumentError) throw e;
      throw new DocumentError("Could not read this PDF. It may be corrupted or password protected.");
    }
  } else if (kind === "docx") {
    mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    try {
      const { value } = await withTimeout(mammoth.extractRawText({ buffer: buf }), EXTRACT_TIMEOUT_MS, "Reading this document took too long.");
      pages = paginate(clean(value));
    } catch (e) {
      if (e instanceof DocumentError) throw e;
      throw new DocumentError("Could not read this .docx file.");
    }
  } else {
    mime = "text/plain";
    pages = paginate(clean(buf.toString("utf8")));
  }

  const total = pages.reduce((n, p) => n + p.length, 0);
  if (total < 20) {
    throw new DocumentError("No readable text found. Scanned PDFs (images of text) are not supported.");
  }
  if (total > MAX_TOTAL_CHARS) {
    // Keep what fits rather than rejecting a long document
    let acc = 0;
    pages = pages.filter((p) => (acc += p.length) <= MAX_TOTAL_CHARS);
  }
  return { pages, mime };
}

// ─── Retrieval ────────────────────────────────────────────────────────────────

const STOP = new Set([
  "the", "and", "for", "are", "was", "were", "with", "what", "which", "how", "does", "this", "that",
  "from", "about", "tell", "give", "show", "please", "into", "their", "there", "when", "where", "who",
]);

function queryTerms(q: string): string[] {
  const all = q.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const kept = [...new Set(all.filter((t) => !STOP.has(t)))];
  return kept.length ? kept : [...new Set(all)];
}

function passagesOf(pages: string[]) {
  const out: { page: number; text: string }[] = [];
  pages.forEach((text, i) => {
    let cur = "";
    for (const part of text.split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z0-9])/)) {
      if (cur && cur.length + part.length > 900) {
        out.push({ page: i + 1, text: cur.trim() });
        cur = "";
      }
      cur += (cur ? " " : "") + part;
    }
    if (cur.trim()) out.push({ page: i + 1, text: cur.trim() });
  });
  return out;
}

function countOf(hay: string, needle: string) {
  let n = 0;
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) n++;
  return n;
}

/** Keyword search with a simple TF-IDF score. Fast enough to run on every tool call. */
export function searchPages(pages: string[], query: string, limit = 4) {
  const terms = queryTerms(query);
  const passages = passagesOf(pages);
  if (!terms.length || !passages.length) return [];

  const lower = passages.map((p) => p.text.toLowerCase());
  const df = terms.map((t) => lower.reduce((n, l) => n + (l.includes(t) ? 1 : 0), 0));
  const phrase = query.trim().toLowerCase();

  return passages
    .map((p, i) => {
      let score = 0;
      terms.forEach((t, k) => {
        const tf = countOf(lower[i], t);
        if (tf) score += (1 + Math.log(tf)) * Math.log(1 + passages.length / (1 + df[k]));
      });
      if (phrase.length > 4 && lower[i].includes(phrase)) score *= 2;
      return { ...p, score };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((p) => ({ page: p.page, text: p.text.slice(0, 1000) }));
}

/** Text of a page range, capped so one tool result stays small. */
export function readPageRange(pages: string[], from: number, to: number, maxChars = 7000) {
  const start = Math.max(1, from);
  const end = Math.min(pages.length, Math.max(start, to), start + 5);
  let out = "";
  for (let p = start; p <= end; p++) {
    const chunk = `--- page ${p} ---\n${pages[p - 1] ?? ""}\n`;
    if (out.length + chunk.length > maxChars) {
      out += chunk.slice(0, Math.max(0, maxChars - out.length)) + "\n[truncated]";
      break;
    }
    out += chunk;
  }
  return { text: out, from: start, to: end };
}
