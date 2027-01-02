import type { CanvasElement, Proposal } from "@/app/notebook/[id]/canvas-store";
import type { AgentOp, ElementSpec } from "@/lib/notebooks/elements";
import { changesToPatch, mergeSpec, specToDraft, type Draft } from "./element-factory";
import { overlaps, placeDrafts, rectOf, type Rect } from "./placement";

const MAX_EXTRA_PAGES = 3;

interface PageDrafts { title?: string; drafts: Draft[] }

/** Fill new pages with drafts; whatever does not fit spills onto further pages. */
function layoutNewPages(pages: PageDrafts[]): Proposal["newPages"] {
  const out: Proposal["newPages"] = [];
  const queue = [...pages];
  while (queue.length && out.length < MAX_EXTRA_PAGES + pages.length) {
    const next = queue.shift()!;
    const { placed, overflow } = placeDrafts(next.drafts, [], "");
    out.push({ title: next.title, elements: placed });
    if (overflow.length && placed.length > 0) queue.unshift({ title: next.title ? `${next.title} (cont.)` : "Continued", drafts: overflow });
  }
  return out;
}

export interface BuildArgs {
  pageId: string;
  /** Elements on the page right now. */
  current: CanvasElement[];
  /** A proposal the user has not decided on yet: its elements count as occupied. */
  pending: Proposal | null;
  /** Drafts for the current page. */
  drafts: Draft[];
  /** Drafts for pages to create. */
  pages?: PageDrafts[];
  /** Patches for existing elements (already in merged-props form). */
  updates?: Record<string, Partial<CanvasElement>>;
}

/** Place everything in free space and return the proposal (merged with any pending one). */
export function buildProposal(a: BuildArgs): Proposal {
  const updates = { ...(a.pending?.updates ?? {}), ...(a.updates ?? {}) };

  const occupied: Rect[] = [
    ...a.current.map((e) => rectOf({ ...e, ...(updates[e.id] ?? {}) })),
    ...(a.pending?.adds ?? []).map(rectOf),
  ];

  const { placed, overflow } = placeDrafts(a.drafts, occupied, a.pageId);
  const extra: PageDrafts[] = [...(a.pages ?? [])];
  // Content that does not fit here continues on a new page; never on top of existing elements
  if (overflow.length) extra.push({ title: "Continued", drafts: overflow });

  return {
    pageId: a.pageId,
    adds: [...(a.pending?.adds ?? []), ...placed],
    updates,
    newPages: [...(a.pending?.newPages ?? []), ...layoutNewPages(extra)],
  };
}

/** write mode: turn the agent's tool calls into a proposal. */
export function proposalFromOps(args: {
  pageId: string;
  ops: AgentOp[];
  current: CanvasElement[];
  pending: Proposal | null;
  /** e1 -> real element id, as sent to the model. */
  aliasToId: Record<string, string>;
}): Proposal | null {
  const { ops, current, aliasToId } = args;
  const specs = new Map<string, { page: string; spec: ElementSpec }>();
  const pageTitles = new Map<string, string | undefined>();

  for (const op of ops) {
    if (op.op === "create_page") pageTitles.set(op.ref, op.title);
    if (op.op === "add") specs.set(op.ref, { page: op.page, spec: op.spec });
  }

  const updates: Record<string, Partial<CanvasElement>> = {};
  for (const op of ops) {
    if (op.op !== "update") continue;
    const created = specs.get(op.id);
    if (created) {
      created.spec = mergeSpec(created.spec, op.changes); // edit of something added in this same run
      continue;
    }
    const id = aliasToId[op.id];
    const el = current.find((e) => e.id === id);
    if (!el) continue;
    const patch = changesToPatch(el, { ...op.changes });
    if (!patch) continue;

    // Moving or resizing must not land on other elements
    if (patch.x !== undefined || patch.y !== undefined || patch.width !== undefined || patch.height !== undefined) {
      const moved = rectOf({ ...el, ...patch });
      const blocked = current.some((o) => o.id !== el.id && overlaps(moved, rectOf({ ...o, ...(updates[o.id] ?? {}) }), 4));
      if (blocked) { delete patch.x; delete patch.y; delete patch.width; delete patch.height; }
    }
    if (Object.keys(patch).length) updates[el.id] = { ...(updates[el.id] ?? {}), ...patch };
  }

  const currentDrafts: Draft[] = [];
  const perPage = new Map<string, Draft[]>();
  for (const { page, spec } of specs.values()) {
    const d = specToDraft(spec);
    if (page === "current") currentDrafts.push(d);
    else perPage.set(page, [...(perPage.get(page) ?? []), d]);
  }

  const pages: PageDrafts[] = [...pageTitles.entries()].map(([ref, title]) => {
    const drafts = perPage.get(ref) ?? [];
    if (title) drafts.unshift(specToDraft({ type: "text", text: title, style: "title" }));
    return { title, drafts };
  });

  if (!currentDrafts.length && !pages.some((p) => p.drafts.length) && !Object.keys(updates).length) return null;

  return buildProposal({ pageId: args.pageId, current, pending: args.pending, drafts: currentDrafts, pages, updates });
}

/** "Add to notebook": place converted Markdown in free space. */
export function proposalFromDrafts(args: {
  pageId: string;
  drafts: Draft[];
  current: CanvasElement[];
  pending: Proposal | null;
}): Proposal | null {
  if (!args.drafts.length) return null;
  return buildProposal({ pageId: args.pageId, current: args.current, pending: args.pending, drafts: args.drafts });
}

export function proposalCounts(p: Proposal) {
  const pageElements = p.newPages.reduce((n, pg) => n + pg.elements.length, 0);
  return {
    adds: p.adds.length,
    updates: Object.keys(p.updates).length,
    pages: p.newPages.length,
    total: p.adds.length + Object.keys(p.updates).length + pageElements,
  };
}
