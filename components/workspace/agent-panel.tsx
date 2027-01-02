"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Check,
  Copy,
  FileText,
  MessageSquare,
  Paperclip,
  PenLine,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { PageData } from "@/app/notebook/[id]/page-canvas";
import type { AgentMode } from "@/lib/agent/events";
import { AGENT_MODELS, DEFAULT_AGENT_MODEL } from "@/lib/agent/models";
import type { AgentOp } from "@/lib/notebooks/elements";
import { AgentMarkdown } from "./agent-markdown";
import {
  deleteDocument, listDocuments, streamAgent, uploadDocument, type AgentDocMeta,
} from "./agent-client";
import { SelectionPopover, useReplySelection } from "./agent-selection";
import { markdownToDrafts, specToDraft } from "./element-factory";
import { proposalCounts, proposalFromDrafts, proposalFromOps } from "./proposal";
import { summarizePage, suggestionsFor, type Suggestion } from "./page-summary";
import { useNotebookDoc } from "./use-notebook-doc";

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: AgentMode;
  steps: string[];
  status?: string;
  streaming?: boolean;
  error?: string;
  /** Elements this reply proposed (write mode). */
  proposed?: number;
  stopped?: "max_turns" | "timeout" | "user";
  added?: boolean;
}

// Keeps the conversation when the panel is closed and reopened
const chatCache = new Map<string, ChatMsg[]>();

const MAX_DOC_MB = 5;
const DOC_EXT = /\.(pdf|docx|txt|md|markdown)$/i;
const uid = () => crypto.randomUUID();

interface AgentPanelProps {
  notebookId: string;
  pages: PageData[];
  activePageId: string;
  onClose: () => void;
  /** Called after the agent created a page so the workspace can show it. */
  onPageCreated: (page: PageData) => void;
  className?: string;
}

export function AgentPanel({ notebookId, pages, activePageId, onClose, onPageCreated, className }: AgentPanelProps) {
  const doc = useNotebookDoc(activePageId);
  const [messages, setMessages] = useState<ChatMsg[]>(() => chatCache.get(notebookId) ?? []);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<AgentMode>("chat");
  const [model, setModel] = useState<string>(DEFAULT_AGENT_MODEL);
  const [docs, setDocs] = useState<AgentDocMeta[]>([]);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);
  // Latest values for async callbacks (effects keep these current)
  const latest = useRef({ pages, activePageId, proposal: doc.proposal, messages });
  useEffect(() => { latest.current = { pages, activePageId, proposal: doc.proposal, messages }; });

  const { selection, clear: clearSelection } = useReplySelection(listRef);

  // Page context is re-read on every render, and again right before each send
  const summary = summarizePage(doc.elements, doc.proposal);
  const pageNumber = pages.find((p) => p.id === activePageId)?.pageNumber ?? 1;
  const chips = suggestionsFor(summary, selectedDocs.length > 0);

  useEffect(() => { chatCache.set(notebookId, messages); }, [notebookId, messages]);

  useEffect(() => {
    let alive = true;
    void listDocuments(notebookId).then((d) => { if (alive) setDocs(d); });
    return () => { alive = false; abortRef.current?.abort(); };
  }, [notebookId]);

  // Follow the stream unless the user scrolled up
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const patch = useCallback((id: string, fn: (m: ChatMsg) => Partial<ChatMsg>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...fn(m) } : m)));
  }, []);

  function scrollToPage(pageId: string) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(`[data-page-id="${pageId}"]`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }

  // ── Send a message ─────────────────────────────────────────────────────────
  async function send(text: string, forceMode?: AgentMode) {
    const message = text.trim();
    if (!message || running) return;
    const runMode = forceMode ?? mode;
    if (forceMode) setMode(forceMode);

    // Refresh the page context right now, not from an earlier render
    const pageId = latest.current.activePageId;
    const fresh = doc.getElements(pageId);
    const ctx = summarizePage(fresh, latest.current.proposal);

    const history = latest.current.messages
      .filter((m) => m.content.trim() && !m.error)
      .slice(-12)
      .map((m) => ({
        role: m.role,
        content: (m.content + (m.proposed ? `\n\n[I proposed ${m.proposed} notebook elements.]` : "")).slice(0, 3000),
      }));

    const userMsg: ChatMsg = { id: uid(), role: "user", content: message, mode: runMode, steps: [] };
    const asst: ChatMsg = { id: uid(), role: "assistant", content: "", mode: runMode, steps: [], status: "Thinking…", streaming: true };
    setMessages((prev) => [...prev, userMsg, asst]);
    setInput("");
    setRunning(true);
    stickToBottom.current = true;

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const ops: AgentOp[] = [];
    let stopped: ChatMsg["stopped"];
    let failure: string | undefined;

    try {
      await streamAgent(
        {
          notebookId,
          mode: runMode,
          model,
          message,
          history,
          pageSummary: ctx.text,
          elementIds: Object.keys(ctx.aliasToId),
          documentIds: selectedDocs,
        },
        ctrl.signal,
        (ev) => {
          if (ev.t === "status") patch(asst.id, () => ({ status: ev.v }));
          else if (ev.t === "text") patch(asst.id, (m) => ({ content: m.content + ev.v, status: undefined }));
          else if (ev.t === "step") patch(asst.id, (m) => ({ steps: [...m.steps, ev.label] }));
          else if (ev.t === "op") ops.push(ev.op);
          else if (ev.t === "error") failure = ev.v;
          else if (ev.t === "done") stopped = ev.stopped;
        }
      );
    } catch (err) {
      if (ctrl.signal.aborted) stopped = "user";
      else failure = err instanceof Error ? err.message : "Something went wrong.";
    }

    // Everything the agent wanted to write becomes ONE proposal to review
    let proposed = 0;
    if (ops.length) {
      const proposal = proposalFromOps({
        pageId,
        ops,
        current: doc.getElements(pageId),
        pending: latest.current.proposal,
        aliasToId: ctx.aliasToId,
      });
      if (proposal) {
        doc.setProposal(proposal);
        proposed = proposalCounts(proposal).total;
        scrollToPage(proposal.pageId);
      } else {
        failure ??= "The agent's changes could not be applied.";
      }
    }

    patch(asst.id, () => ({ streaming: false, status: undefined, error: failure, stopped, proposed: proposed || undefined }));
    setRunning(false);
    abortRef.current = null;
  }

  function stop() {
    abortRef.current?.abort();
  }

  // ── Put agent content on the page (as a preview) ───────────────────────────
  function propose(drafts: ReturnType<typeof markdownToDrafts>, msgId?: string) {
    const pageId = latest.current.activePageId;
    const proposal = proposalFromDrafts({
      pageId,
      drafts,
      current: doc.getElements(pageId),
      pending: latest.current.proposal,
    });
    if (!proposal) return setNotice("There is nothing to add from that text.");
    doc.setProposal(proposal);
    scrollToPage(proposal.pageId);
    if (msgId) patch(msgId, () => ({ added: true }));
  }

  function addReplyToNotebook(m: ChatMsg) {
    propose(markdownToDrafts(m.content), m.id);
  }

  function addSelection() {
    if (!selection) return;
    propose(markdownToDrafts(selection.markdown));
    clearSelection();
  }

  function addSelectionAsSticky() {
    if (!selection) return;
    propose([specToDraft({ type: "sticky", text: selection.plain.slice(0, 600), color: "yellow" })]);
    clearSelection();
  }

  function askFollowUp() {
    if (!selection) return;
    const quote = selection.plain.replace(/\s+/g, " ").slice(0, 200);
    setInput(`About “${quote}”: `);
    clearSelection();
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });
  }

  // ── Keep / Discard ─────────────────────────────────────────────────────────
  async function keepProposal() {
    const p = doc.proposal;
    if (!p) return;
    doc.setProposal(null);

    // Changes to this page: one undo step
    doc.update(p.pageId, (els) => [...els.map((e) => (p.updates[e.id] ? { ...e, ...p.updates[e.id] } : e)), ...p.adds]);

    // New pages (from create_page, or content that did not fit)
    let last = latest.current.pages.reduce((n, pg) => Math.max(n, pg.pageNumber), 0);
    for (let i = 0; i < p.newPages.length; i++) {
      try {
        const res = await fetch(`/api/notebooks/${notebookId}/pages`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ insertAfterPageNumber: last }),
        });
        if (!res.ok) throw new Error();
        const page = (await res.json()) as PageData;
        last = page.pageNumber;
        doc.ensureLoaded(page.id); // so the new page is not fetched (empty) over our content
        onPageCreated(page);
        doc.update(page.id, () => p.newPages[i].elements.map((e) => ({ ...e, props: { ...e.props, pageId: page.id } })));
      } catch {
        // Offer the pages that were not created yet again
        doc.setProposal({ pageId: p.pageId, adds: [], updates: {}, newPages: p.newPages.slice(i) });
        setNotice("Could not create a new page. Try Keep again.");
        return;
      }
    }
  }

  function discardProposal() {
    doc.setProposal(null);
  }

  // ── Documents ──────────────────────────────────────────────────────────────
  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!DOC_EXT.test(file.name)) return setNotice("Upload a PDF, DOCX, TXT or MD file.");
    if (file.size > MAX_DOC_MB * 1024 * 1024) return setNotice(`That file is over ${MAX_DOC_MB} MB.`);
    setUploading(true);
    try {
      const meta = await uploadDocument(notebookId, file);
      setDocs((prev) => [meta, ...prev]);
      setSelectedDocs((prev) => [...prev, meta.id]);
      setNotice(`${meta.name} is ready (${meta.pageCount} page${meta.pageCount === 1 ? "" : "s"}).`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeDoc(id: string) {
    setDocs((prev) => prev.filter((d) => d.id !== id));
    setSelectedDocs((prev) => prev.filter((d) => d !== id));
    await deleteDocument(id);
  }

  function copy(m: ChatMsg) {
    void navigator.clipboard?.writeText(m.content);
    setCopied(m.id);
    setTimeout(() => setCopied((c) => (c === m.id ? null : c)), 1500);
  }

  function runChip(s: Suggestion) {
    void send(s.prompt, s.mode);
  }

  const counts = doc.proposal ? proposalCounts(doc.proposal) : null;
  const previewPage = doc.proposal ? pages.find((p) => p.id === doc.proposal!.pageId)?.pageNumber : undefined;

  return (
    <aside
      aria-label="AI Agent"
      className={cn("flex h-full min-h-0 min-w-0 flex-col border-l border-white/[0.07] text-zinc-200", className)}
      style={{ background: "rgba(13,13,15,0.97)" }}
    >
      {/* Header */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-white/[0.07] px-3">
        <span
          className="flex size-6 items-center justify-center rounded-lg"
          style={{ background: "linear-gradient(135deg,#8b5cf6,#38bdf8)" }}
        >
          <HugeiconsIcon icon={Sparkles} size={13} strokeWidth={2} color="white" />
        </span>
        <span className="text-sm font-semibold text-zinc-100">AI Agent</span>

        <div className="ml-auto flex items-center gap-0.5">
          <DropdownMenu>
            <DropdownMenuTrigger
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-zinc-400 outline-none hover:bg-white/8 hover:text-zinc-200 focus-visible:ring-2 focus-visible:ring-sky-500/50"
              aria-label="Choose model"
            >
              {AGENT_MODELS.find((m) => m.id === model)?.label ?? "Model"} ▾
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="w-52 border-zinc-800 bg-zinc-900">
              {AGENT_MODELS.map((m) => (
                <DropdownMenuItem key={m.id} className="cursor-pointer text-xs text-zinc-300 focus:bg-zinc-800" onClick={() => setModel(m.id)}>
                  <span className="flex-1">{m.label}</span>
                  <span className="text-[10px] text-zinc-500">{m.hint}</span>
                  {m.id === model && <HugeiconsIcon icon={Check} size={12} color="#38bdf8" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost" size="icon-sm" className="text-zinc-400" aria-label="Clear chat" title="Clear chat"
            disabled={running || messages.length === 0}
            onClick={() => setMessages([])}
          >
            <HugeiconsIcon icon={RotateCcw} size={14} strokeWidth={1.8} />
          </Button>
          <Button variant="ghost" size="icon-sm" className="text-zinc-400" aria-label="Close AI Agent" onClick={onClose}>
            <HugeiconsIcon icon={X} size={15} strokeWidth={1.8} />
          </Button>
        </div>
      </div>

      {/* Mode toggle */}
      <div className="shrink-0 px-3 pt-2.5">
        <div role="radiogroup" aria-label="Agent mode" className="grid grid-cols-2 gap-0.5 rounded-xl border border-white/[0.07] bg-white/[0.04] p-0.5">
          {([
            ["chat", "Reply in chat", MessageSquare],
            ["write", "Write to notebook", PenLine],
          ] as const).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={mode === id}
              disabled={running}
              onClick={() => setMode(id)}
              className={cn(
                "flex h-7 items-center justify-center gap-1.5 rounded-lg text-xs font-medium outline-none transition-colors motion-reduce:transition-none",
                "focus-visible:ring-2 focus-visible:ring-sky-500/50 disabled:opacity-60",
                mode === id ? "bg-sky-500/20 text-sky-300" : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              <HugeiconsIcon icon={icon} size={13} strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 px-0.5 text-[11px] text-zinc-500">
          Page {pageNumber} · {summary.total} element{summary.total === 1 ? "" : "s"} read
        </p>
      </div>

      {/* Messages */}
      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3"
      >
        {messages.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
            Ask about this page or an attached document, or tell me what to write on the page.
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-8 rounded-2xl rounded-br-md bg-sky-500/15 px-3 py-2 text-[13px] leading-relaxed text-zinc-100">
              <span className="whitespace-pre-wrap break-words">{m.content}</span>
              <div className="mt-1 text-[10px] text-sky-300/60">{m.mode === "write" ? "Write to notebook" : "Reply in chat"}</div>
            </div>
          ) : (
            <div key={m.id} data-agent-reply className="space-y-2">
              {m.steps.length > 0 && (
                <ul className="space-y-0.5" aria-label="Agent steps">
                  {m.steps.slice(-6).map((s, i) => (
                    <li key={i} className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <HugeiconsIcon icon={Check} size={11} color="#34d399" /> <span className="truncate">{s}</span>
                    </li>
                  ))}
                </ul>
              )}

              {m.content ? <AgentMarkdown text={m.content} /> : null}

              {m.status && (
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span className="flex gap-1" aria-hidden>
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="size-1.5 rounded-full bg-violet-400 motion-safe:animate-pulse" style={{ animationDelay: `${i * 160}ms` }} />
                    ))}
                  </span>
                  {m.status}
                </div>
              )}

              {m.error && (
                <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300">
                  {m.error}
                </p>
              )}
              {m.stopped === "max_turns" && <p className="text-[11px] text-amber-400/80">Stopped at the step limit. Ask again to continue.</p>}
              {m.stopped === "timeout" && <p className="text-[11px] text-amber-400/80">This took too long and was stopped. Try a narrower question.</p>}
              {m.stopped === "user" && <p className="text-[11px] text-zinc-500">Stopped.</p>}
              {m.proposed ? (
                <p className="text-[11px] text-violet-300">{m.proposed} element{m.proposed === 1 ? "" : "s"} proposed. Review them on the page.</p>
              ) : null}

              {!m.streaming && m.content && (
                <div className="flex items-center gap-1 pt-0.5">
                  <Button
                    variant="secondary" size="xs"
                    className="bg-white/[0.07] text-zinc-200 hover:bg-white/[0.12]"
                    onClick={() => addReplyToNotebook(m)}
                  >
                    <HugeiconsIcon icon={m.added ? Check : Plus} size={12} strokeWidth={2} />
                    {m.added ? "Added, add again" : "Add to notebook"}
                  </Button>
                  <Button variant="ghost" size="xs" className="text-zinc-500" onClick={() => copy(m)} aria-label="Copy reply">
                    <HugeiconsIcon icon={copied === m.id ? Check : Copy} size={12} strokeWidth={1.8} />
                    {copied === m.id ? "Copied" : "Copy"}
                  </Button>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {selection && (
        <SelectionPopover selection={selection} onAdd={addSelection} onSticky={addSelectionAsSticky} onFollowUp={askFollowUp} />
      )}

      {/* Footer */}
      <div className="shrink-0 space-y-2 border-t border-white/[0.07] p-3">
        {notice && (
          <p role="status" className="rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-xs text-zinc-300">{notice}</p>
        )}

        {/* Keep / Discard */}
        {counts && doc.proposal && (
          <div className="flex items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 p-2">
            <div className="min-w-0 flex-1 text-xs text-violet-100">
              <div className="font-medium">Preview on page {previewPage ?? "?"}</div>
              <div className="truncate text-[11px] text-violet-200/70">
                {[
                  counts.adds ? `${counts.adds} new` : "",
                  counts.updates ? `${counts.updates} changed` : "",
                  counts.pages ? `${counts.pages} new page${counts.pages === 1 ? "" : "s"}` : "",
                ].filter(Boolean).join(" · ")}
              </div>
            </div>
            <Button variant="ghost" size="sm" className="text-zinc-300" onClick={discardProposal}>Discard</Button>
            <Button size="sm" className="bg-violet-500 text-white hover:bg-violet-400" onClick={() => void keepProposal()}>Keep</Button>
          </div>
        )}

        {/* Documents */}
        {(docs.length > 0 || uploading) && (
          <div className="flex flex-wrap gap-1.5">
            {docs.map((d) => {
              const on = selectedDocs.includes(d.id);
              return (
                <span
                  key={d.id}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1 rounded-full border py-0.5 pl-2 pr-1 text-[11px]",
                    on ? "border-sky-500/40 bg-sky-500/15 text-sky-200" : "border-white/10 bg-white/5 text-zinc-400"
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={on}
                    title={on ? "The agent can read this. Click to exclude." : "Click to let the agent read this."}
                    onClick={() => setSelectedDocs((prev) => (on ? prev.filter((i) => i !== d.id) : [...prev, d.id]))}
                    className="inline-flex min-w-0 items-center gap-1 outline-none focus-visible:underline"
                  >
                    <HugeiconsIcon icon={FileText} size={11} strokeWidth={1.8} />
                    <span className="max-w-[140px] truncate">{d.name}</span>
                    <span className="text-zinc-500">{d.pageCount}p</span>
                  </button>
                  <button
                    type="button" aria-label={`Remove ${d.name}`}
                    onClick={() => void removeDoc(d.id)}
                    className="flex size-4 items-center justify-center rounded-full text-zinc-500 hover:bg-white/10 hover:text-zinc-200"
                  >
                    <HugeiconsIcon icon={X} size={10} strokeWidth={2} />
                  </button>
                </span>
              );
            })}
            {uploading && <span className="text-[11px] text-zinc-400 motion-safe:animate-pulse">Reading document…</span>}
          </div>
        )}

        {/* Suggestions */}
        {!running && (
          <div className="flex flex-wrap gap-1.5" aria-label="Suggestions">
            {chips.map((s) => (
              <Button
                key={s.label} variant="outline" size="sm"
                className="h-7 rounded-full border-white/10 bg-white/[0.04] px-3 text-xs text-zinc-300 hover:bg-white/10"
                onClick={() => runChip(s)}
              >
                {s.label}
              </Button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="flex items-end gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] p-1.5 focus-within:border-sky-500/50">
          <input
            ref={fileRef} type="file" className="sr-only" tabIndex={-1}
            accept=".pdf,.docx,.txt,.md,.markdown"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button
            variant="ghost" size="icon-sm" className="text-zinc-400" aria-label="Attach a PDF or document (max 5 MB)"
            title="Attach a PDF, DOCX, TXT or MD file (max 5 MB)"
            disabled={uploading || running}
            onClick={() => fileRef.current?.click()}
          >
            <HugeiconsIcon icon={Paperclip} size={15} strokeWidth={1.8} />
          </Button>
          <Textarea
            ref={inputRef}
            value={input}
            maxLength={4000}
            rows={1}
            placeholder={mode === "write" ? "Tell me what to write on the page…" : "Ask anything about this page or document…"}
            aria-label="Message the AI Agent"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(input);
              }
            }}
            className="max-h-32 min-h-8 flex-1 resize-none border-0 bg-transparent px-1 py-1.5 text-[13px] shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          {running ? (
            <Button size="icon-sm" className="bg-zinc-200 text-zinc-900 hover:bg-white" aria-label="Stop" onClick={stop}>
              <HugeiconsIcon icon={Square} size={12} strokeWidth={2.4} />
            </Button>
          ) : (
            <Button
              size="icon-sm" className="bg-sky-500 text-white hover:bg-sky-400" aria-label="Send"
              disabled={!input.trim()} onClick={() => void send(input)}
            >
              <HugeiconsIcon icon={Send} size={14} strokeWidth={2} />
            </Button>
          )}
        </div>
      </div>
    </aside>
  );
}
