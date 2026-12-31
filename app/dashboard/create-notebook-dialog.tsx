"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { Check, ImagePlus, Loader2, X } from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface NotebookData {
  id: string;
  title: string;
  coverUrl: string | null;
  coverColor: string | null;
  template: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (notebook: NotebookData) => void;
}

// ─── Cover colours (inline styles — never dynamic Tailwind classes) ──────────

interface CoverOption {
  id: string;
  label: string;
  style: React.CSSProperties;
}

const COVER_OPTIONS: CoverOption[] = [
  { id: "sky-indigo",    label: "Ocean",    style: { background: "linear-gradient(135deg,#0ea5e9,#6366f1)" } },
  { id: "violet-purple", label: "Violet",   style: { background: "linear-gradient(135deg,#8b5cf6,#7c3aed)" } },
  { id: "rose-pink",     label: "Rose",     style: { background: "linear-gradient(135deg,#f43f5e,#ec4899)" } },
  { id: "amber-orange",  label: "Amber",    style: { background: "linear-gradient(135deg,#f59e0b,#ea580c)" } },
  { id: "emerald-teal",  label: "Forest",   style: { background: "linear-gradient(135deg,#10b981,#0d9488)" } },
  { id: "cyan-blue",     label: "Cyan",     style: { background: "linear-gradient(135deg,#06b6d4,#3b82f6)" } },
  { id: "fuchsia-pink",  label: "Fuchsia",  style: { background: "linear-gradient(135deg,#d946ef,#ec4899)" } },
  { id: "lime-green",    label: "Lime",     style: { background: "linear-gradient(135deg,#84cc16,#16a34a)" } },
  { id: "slate-dark",    label: "Slate",    style: { background: "linear-gradient(135deg,#334155,#0f172a)" } },
  { id: "warm-gold",     label: "Gold",     style: { background: "linear-gradient(135deg,#fbbf24,#b45309)" } },
  { id: "cherry",        label: "Cherry",   style: { background: "linear-gradient(135deg,#be123c,#9f1239)" } },
  { id: "midnight",      label: "Midnight", style: { background: "linear-gradient(135deg,#1e1b4b,#312e81)" } },
];

// ─── Templates ───────────────────────────────────────────────────────────────

interface Template {
  id: string;
  label: string;
  description: string;
  preview: React.ReactNode;
}

interface TemplateCategory {
  id: string;
  label: string;
  templates: Template[];
}

// All template previews rendered as inline SVG/divs — no dynamic Tailwind classes
function BlankPreview() {
  return <div className="w-full h-full bg-white rounded" />;
}
function LinedPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden flex flex-col justify-around px-1.5 py-2">
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} style={{ height: 1, background: "#bfdbfe" }} />
      ))}
    </div>
  );
}
function GridPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden" style={{
      backgroundImage: "linear-gradient(#dbeafe 1px,transparent 1px),linear-gradient(90deg,#dbeafe 1px,transparent 1px)",
      backgroundSize: "10px 10px",
    }} />
  );
}
function DottedPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden" style={{
      backgroundImage: "radial-gradient(circle,#93c5fd 1px,transparent 1px)",
      backgroundSize: "8px 8px",
    }} />
  );
}
function DailyPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1.5 flex flex-col gap-1">
      <div style={{ height: 6, width: "60%", borderRadius: 2, background: "#6366f1" }} />
      {["08:00","09:00","10:00","11:00"].map(t => (
        <div key={t} className="flex gap-1 items-center">
          <div style={{ width: 20, height: 4, background: "#e0e7ff", borderRadius: 2 }} />
          <div style={{ flex: 1, height: 4, background: "#f3f4f6", borderRadius: 2 }} />
        </div>
      ))}
    </div>
  );
}
function WeeklyPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1 flex gap-0.5">
      {["M","T","W","T","F","S","S"].map((d, i) => (
        <div key={i} className="flex-1 flex flex-col gap-0.5">
          <div style={{ height: 6, background: "#6366f1", borderRadius: 2, display:"flex", alignItems:"center", justifyContent:"center" }}>
            <span style={{ fontSize: 4, color: "white", fontWeight: 700 }}>{d}</span>
          </div>
          {Array.from({ length: 4 }).map((_, j) => (
            <div key={j} style={{ height: 4, background: "#f3f4f6", borderRadius: 2 }} />
          ))}
        </div>
      ))}
    </div>
  );
}
function MonthlyPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1 flex flex-col gap-0.5">
      <div style={{ height: 6, background: "#6366f1", borderRadius: 2, marginBottom: 2 }} />
      <div className="grid gap-0.5" style={{ gridTemplateColumns: "repeat(7,1fr)" }}>
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={i} style={{ height: 6, background: i < 7 ? "#e0e7ff" : "#f3f4f6", borderRadius: 1 }} />
        ))}
      </div>
    </div>
  );
}
function ContentPlanPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1.5 flex flex-col gap-1">
      <div style={{ height: 6, width: "70%", background: "#f43f5e", borderRadius: 2 }} />
      {[70, 50, 85, 40].map((w, i) => (
        <div key={i} style={{ height: 4, width: `${w}%`, background: "#fce7f3", borderRadius: 2 }} />
      ))}
    </div>
  );
}
function BrainstormPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden relative">
      <div style={{ position:"absolute", top:"45%", left:"50%", transform:"translate(-50%,-50%)", width:20, height:12, background:"#f59e0b", borderRadius:6 }} />
      {[[20,20],[60,15],[75,55],[30,65],[10,45]].map(([x,y],i) => (
        <div key={i} style={{ position:"absolute", left:`${x}%`, top:`${y}%`, width:12, height:8, background:"#fef3c7", borderRadius:4 }} />
      ))}
    </div>
  );
}
function IdeaJournalPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1.5 flex flex-col gap-1">
      <div style={{ height: 6, width: "55%", background: "#a78bfa", borderRadius: 2 }} />
      {[90, 60, 75].map((w, i) => (
        <div key={i} style={{ height: 4, width: `${w}%`, background: "#f5f3ff", borderRadius: 2 }} />
      ))}
      <div style={{ height: 16, background: "#f5f3ff", borderRadius: 2, marginTop: 2 }} />
    </div>
  );
}
function StudyNotesPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1.5 flex flex-col gap-1">
      <div style={{ height: 6, width: "80%", background: "#10b981", borderRadius: 2 }} />
      <div className="flex gap-1 flex-1">
        <div style={{ flex: 1, background: "#ecfdf5", borderRadius: 2 }} />
        <div style={{ width: 20, background: "#d1fae5", borderRadius: 2 }} />
      </div>
    </div>
  );
}
function CornellPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1 flex flex-col gap-0.5">
      <div style={{ height: 6, background: "#10b981", borderRadius: 2 }} />
      <div className="flex gap-0.5 flex-1">
        <div style={{ width: "30%", background: "#ecfdf5", borderRadius: 2 }} />
        <div style={{ flex: 1, background: "#f9fafb", borderRadius: 2 }} />
      </div>
      <div style={{ height: 10, background: "#ecfdf5", borderRadius: 2 }} />
    </div>
  );
}
function ResearchPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1.5 flex flex-col gap-1">
      <div style={{ height: 6, width: "65%", background: "#0ea5e9", borderRadius: 2 }} />
      {[1,2,3].map(i => (
        <div key={i} className="flex gap-1 items-start">
          <div style={{ width: 5, height: 5, borderRadius: "50%", background: "#bae6fd", flexShrink: 0, marginTop: 1 }} />
          <div style={{ flex: 1, height: 4, background: "#f0f9ff", borderRadius: 2 }} />
        </div>
      ))}
    </div>
  );
}
function ProjectPlanPreview() {
  return (
    <div className="w-full h-full bg-white rounded overflow-hidden p-1 flex flex-col gap-0.5">
      <div style={{ height: 5, width: "60%", background: "#6366f1", borderRadius: 2 }} />
      {[["60%","#e0e7ff"],["80%","#c7d2fe"],["40%","#e0e7ff"],["90%","#c7d2fe"]].map(([w,bg],i) => (
        <div key={i} className="flex gap-0.5 items-center">
          <div style={{ width: 15, height: 4, background: "#f3f4f6", borderRadius: 2 }} />
          <div style={{ width: w as string, height: 4, background: bg as string, borderRadius: 2 }} />
        </div>
      ))}
    </div>
  );
}
function TechNotesPreview() {
  return (
    <div className="w-full h-full rounded overflow-hidden" style={{ background: "#0f172a", padding: 6 }}>
      {["function main() {","  // TODO","  return null;","}"].map((line, i) => (
        <div key={i} className="flex gap-1 items-center" style={{ marginBottom: 3 }}>
          <span style={{ color: "#334155", fontSize: 5, width: 8, textAlign: "right", flexShrink: 0 }}>{i + 1}</span>
          <span style={{ color: i === 1 ? "#64748b" : "#7dd3fc", fontSize: 5 }}>{line}</span>
        </div>
      ))}
    </div>
  );
}

const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  {
    id: "basic", label: "Basic",
    templates: [
      { id: "blank",  label: "Blank",  description: "Clean empty page",        preview: <BlankPreview /> },
      { id: "lined",  label: "Lined",  description: "Horizontal ruled lines",  preview: <LinedPreview /> },
      { id: "grid",   label: "Grid",   description: "Square grid layout",      preview: <GridPreview /> },
      { id: "dotted", label: "Dotted", description: "Dot grid layout",         preview: <DottedPreview /> },
    ],
  },
  {
    id: "planners", label: "Planners",
    templates: [
      { id: "daily",   label: "Daily",   description: "Hour-by-hour day plan",  preview: <DailyPreview /> },
      { id: "weekly",  label: "Weekly",  description: "7-day overview",         preview: <WeeklyPreview /> },
      { id: "monthly", label: "Monthly", description: "Full month calendar",    preview: <MonthlyPreview /> },
    ],
  },
  {
    id: "creators", label: "Creators",
    templates: [
      { id: "content-plan",  label: "Content Plan",  description: "Content calendar & pipeline", preview: <ContentPlanPreview /> },
      { id: "brainstorm",    label: "Brainstorm",    description: "Mind-map style canvas",       preview: <BrainstormPreview /> },
      { id: "idea-journal",  label: "Idea Journal",  description: "Free-form idea capture",      preview: <IdeaJournalPreview /> },
    ],
  },
  {
    id: "learning", label: "Learning",
    templates: [
      { id: "study-notes",  label: "Study Notes",  description: "Structured study layout",    preview: <StudyNotesPreview /> },
      { id: "cornell",      label: "Cornell Notes", description: "Cornell note-taking system", preview: <CornellPreview /> },
      { id: "research",     label: "Research",      description: "Research & citations",       preview: <ResearchPreview /> },
    ],
  },
  {
    id: "developers", label: "Developers",
    templates: [
      { id: "project-plan", label: "Project Plan",   description: "Sprint & task tracker",   preview: <ProjectPlanPreview /> },
      { id: "tech-notes",   label: "Technical Notes", description: "Code & architecture log", preview: <TechNotesPreview /> },
    ],
  },
];

// ─── Component ───────────────────────────────────────────────────────────────

export function CreateNotebookDialog({ open, onClose, onCreated }: Props) {
  const [title, setTitle] = useState("");
  const [selectedCover, setSelectedCover] = useState<string>(COVER_OPTIONS[0].id);
  const [customCoverPreview, setCustomCoverPreview] = useState<string | null>(null);
  const [customCoverFile, setCustomCoverFile] = useState<File | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState("blank");
  const [activeCategory, setActiveCategory] = useState("basic");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function reset() {
    setTitle("");
    setSelectedCover(COVER_OPTIONS[0].id);
    setCustomCoverPreview(null);
    setCustomCoverFile(null);
    setSelectedTemplate("blank");
    setActiveCategory("basic");
    setError(null);
    setLoading(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomCoverFile(file);
    setSelectedCover("__custom__");
    const reader = new FileReader();
    reader.onload = (ev) => setCustomCoverPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  }

  async function handleCreate() {
    if (!title.trim()) {
      setError("Please enter a notebook name.");
      return;
    }
    setError(null);
    setLoading(true);

    try {
      let coverUrl: string | null = null;
      let coverColor: string | null = null;

      // Upload custom cover if one was selected
      if (customCoverFile && selectedCover === "__custom__") {
        // 1. Get presigned URL from server
        const urlRes = await fetch("/api/storage/upload-url", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ contentType: customCoverFile.type }),
        });

        if (urlRes.ok) {
          const { url, key } = await urlRes.json();
          // 2. PUT file directly to S3
          const putRes = await fetch(url, {
            method: "PUT",
            headers: { "content-type": customCoverFile.type },
            body: customCoverFile,
          });
          if (putRes.ok) {
            // Store the key path; we'll resolve a presigned URL when displaying
            coverUrl = key;
          }
          // If upload fails, fall back to gradient silently
        }
      } else {
        coverColor = selectedCover;
      }

      // Create notebook in DB
      const res = await fetch("/api/notebooks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          coverUrl,
          coverColor,
          template: selectedTemplate,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.message ?? "Could not create notebook.");
        return;
      }

      const notebook: NotebookData = await res.json();
      onCreated(notebook);
      reset();
      onClose();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  const currentCategory = TEMPLATE_CATEGORIES.find((c) => c.id === activeCategory)!;

  return (
    // Backdrop
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      {/* Dialog panel */}
      <div className="relative w-full max-w-2xl max-h-[90vh] bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-zinc-800 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-white">New Notebook</h2>
            <p className="text-xs text-zinc-500 mt-0.5">Give it a name, pick a cover, and choose a template</p>
          </div>
          <button
            onClick={handleClose}
            className="size-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-5 space-y-6">

            {/* ── Notebook Name ── */}
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-zinc-300">Notebook Name</Label>
              <Input
                autoFocus
                placeholder="e.g. Machine Learning Notes"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
                className="bg-zinc-900 border-zinc-800 text-white placeholder:text-zinc-600
                           focus-visible:border-sky-500/70 focus-visible:ring-sky-500/20"
              />
            </div>

            {/* ── Cover ── */}
            <div className="space-y-3">
              <Label className="text-sm font-semibold text-zinc-300">Cover</Label>

              {/* Scrollable cover grid */}
              <div className="overflow-x-auto pb-1 -mx-1 px-1">
                <div className="flex gap-2.5" style={{ width: "max-content" }}>

                  {/* Upload custom */}
                  <button
                    onClick={() => fileRef.current?.click()}
                    className={cn(
                      "relative shrink-0 w-16 aspect-[3/4] rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all",
                      selectedCover === "__custom__"
                        ? "border-sky-500 ring-2 ring-sky-500/40"
                        : "border-dashed border-zinc-700 hover:border-zinc-500"
                    )}
                    style={customCoverPreview
                      ? { backgroundImage: `url(${customCoverPreview})`, backgroundSize: "cover", backgroundPosition: "center" }
                      : { background: "#18181b" }}
                  >
                    {!customCoverPreview && (
                      <>
                        <ImagePlus className="size-5 text-zinc-500" />
                        <span className="text-[9px] text-zinc-600 font-medium leading-tight text-center px-1">Upload</span>
                      </>
                    )}
                    {selectedCover === "__custom__" && (
                      <div className="absolute inset-0 rounded-xl ring-2 ring-sky-500 flex items-end justify-end p-1">
                        <div className="size-4 rounded-full bg-sky-500 flex items-center justify-center">
                          <Check className="size-2.5 text-white" />
                        </div>
                      </div>
                    )}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

                  {/* Gradient covers */}
                  {COVER_OPTIONS.map((cover) => (
                    <button
                      key={cover.id}
                      onClick={() => setSelectedCover(cover.id)}
                      className="relative shrink-0 w-16 aspect-[3/4] rounded-xl border-2 transition-all overflow-hidden"
                      style={{
                        ...cover.style,
                        borderColor: selectedCover === cover.id ? "#0ea5e9" : "transparent",
                        boxShadow: selectedCover === cover.id ? "0 0 0 3px rgba(14,165,233,0.3)" : "none",
                      }}
                      title={cover.label}
                    >
                      {/* Spine */}
                      <div style={{ position:"absolute", left:0, top:0, bottom:0, width:6, background:"rgba(0,0,0,0.2)" }} />
                      {/* Ruled lines */}
                      <div style={{
                        position:"absolute", inset:0, opacity:0.12,
                        backgroundImage:"repeating-linear-gradient(0deg,transparent,transparent 8px,rgba(255,255,255,0.6) 8px,rgba(255,255,255,0.6) 9px)",
                      }} />
                      {selectedCover === cover.id && (
                        <div style={{ position:"absolute", inset:0, display:"flex", alignItems:"flex-end", justifyContent:"flex-end", padding:4 }}>
                          <div style={{ width:16, height:16, borderRadius:"50%", background:"#0ea5e9", display:"flex", alignItems:"center", justifyContent:"center" }}>
                            <Check style={{ width:10, height:10, color:"white" }} />
                          </div>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ── Template ── */}
            <div className="space-y-3">
              <Label className="text-sm font-semibold text-zinc-300">Page Template</Label>

              {/* Category pills */}
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={cn(
                      "shrink-0 px-3 py-1 rounded-full text-xs font-semibold transition-colors",
                      activeCategory === cat.id
                        ? "bg-sky-500 text-white"
                        : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200"
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Template grid */}
              <div className="grid grid-cols-4 gap-3">
                {currentCategory.templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => setSelectedTemplate(tpl.id)}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-xl p-1.5 border-2 transition-all group",
                      selectedTemplate === tpl.id
                        ? "border-sky-500 bg-sky-500/5"
                        : "border-zinc-800 hover:border-zinc-600 bg-zinc-900/50"
                    )}
                  >
                    {/* Preview thumbnail */}
                    <div className="relative w-full aspect-[3/4] rounded-lg overflow-hidden border border-zinc-700/50">
                      {tpl.preview}
                      {selectedTemplate === tpl.id && (
                        <div className="absolute inset-0 flex items-center justify-center bg-sky-500/10">
                          <div className="size-5 rounded-full bg-sky-500 flex items-center justify-center">
                            <Check className="size-3 text-white" />
                          </div>
                        </div>
                      )}
                    </div>
                    {/* Label */}
                    <span className={cn(
                      "text-[11px] font-medium text-center leading-tight",
                      selectedTemplate === tpl.id ? "text-sky-400" : "text-zinc-400"
                    )}>
                      {tpl.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-4 border-t border-zinc-800 flex items-center gap-3 bg-zinc-950">
          {error && (
            <p className="flex-1 text-sm text-red-400">{error}</p>
          )}
          {!error && <div className="flex-1" />}
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={loading}
            className="border-zinc-700 text-zinc-400 hover:text-white hover:bg-zinc-800"
          >
            Cancel
          </Button>
          <Button
            onClick={handleCreate}
            disabled={loading || !title.trim()}
            className="gap-2 bg-sky-500 hover:bg-sky-400 text-white font-semibold
                       shadow-lg shadow-sky-500/20 min-w-[140px]"
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Creating…
              </>
            ) : (
              "Create Notebook"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
