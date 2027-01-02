import { z } from "zod";

/**
 * Element and tool schemas shared by the agent API route (validation + tool
 * definitions) and the client (turning tool calls into notebook elements).
 * No server-only imports here.
 */

export const PAGE_W = 794;
export const PAGE_H = 1123;

/** Optional layout hints. Without them the element is placed in free space. */
const layout = {
  x: z.number().min(0).max(PAGE_W).optional().describe("Left edge. Only for diagrams: coordinates are relative to the diagram, not the page."),
  y: z.number().min(0).max(PAGE_H).optional().describe("Top edge. Only for diagrams."),
  width: z.number().min(24).max(PAGE_W).optional().describe("Width in px."),
  height: z.number().min(16).max(PAGE_H).optional().describe("Height in px."),
};

export const STICKY_COLORS = ["yellow", "pink", "blue", "green", "purple", "orange"] as const;

export const ElementSpecSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().min(1).max(4000),
    style: z.enum(["title", "heading", "body", "small"]).optional().describe("Defaults to body."),
    ...layout,
  }),
  z.object({
    type: z.literal("sticky"),
    text: z.string().min(1).max(600),
    color: z.enum(STICKY_COLORS).optional(),
    ...layout,
  }),
  z.object({
    type: z.literal("list"),
    style: z.enum(["bullet", "numbered", "checklist"]),
    items: z.array(z.string().min(1).max(300)).min(1).max(40),
    checked: z.array(z.boolean()).max(40).optional().describe("Checklist only: which items are done."),
    ...layout,
  }),
  z.object({
    type: z.literal("table"),
    rows: z.array(z.array(z.string().max(200)).min(1).max(8)).min(1).max(30).describe("First row is the header."),
    ...layout,
  }),
  z.object({
    type: z.literal("code"),
    code: z.string().min(1).max(6000),
    language: z.string().max(30).optional(),
    ...layout,
  }),
  z.object({
    type: z.literal("equation"),
    latex: z.string().min(1).max(500).describe("KaTeX-compatible LaTeX without $ delimiters."),
    ...layout,
  }),
  z.object({
    type: z.literal("shape"),
    shape: z.enum(["rect", "ellipse", "line", "arrow"]),
    label: z.string().max(80).optional().describe("Text shown inside a rect or ellipse."),
    direction: z
      .enum(["right", "left", "down", "up", "down-right", "down-left", "up-right", "up-left"])
      .optional()
      .describe("Line or arrow only: the way it points. Defaults to right."),
    ...layout,
  }),
]);
export type ElementSpec = z.infer<typeof ElementSpecSchema>;

// ─── Tool inputs ─────────────────────────────────────────────────────────────

export const AddElementInput = z.object({
  element: ElementSpecSchema,
  page: z
    .string()
    .optional()
    .describe('"current" (default) or a page ref returned by create_page.'),
});
export type AddElementArgs = z.infer<typeof AddElementInput>;

export const UpdateElementInput = z.object({
  id: z.string().min(1).describe("Element id from the page summary, e.g. e3."),
  changes: z
    .object({
      text: z.string().max(4000).optional().describe("New text for a text or sticky element."),
      items: z.array(z.string().max(300)).max(40).optional().describe("New items for a list."),
      checked: z.array(z.boolean()).max(40).optional(),
      rows: z.array(z.array(z.string().max(200)).max(8)).max(30).optional().describe("New table rows."),
      code: z.string().max(6000).optional(),
      language: z.string().max(30).optional(),
      latex: z.string().max(500).optional(),
      color: z.enum(STICKY_COLORS).optional().describe("Sticky note colour."),
      x: z.number().min(0).max(PAGE_W).optional(),
      y: z.number().min(0).max(PAGE_H).optional(),
      width: z.number().min(24).max(PAGE_W).optional(),
      height: z.number().min(16).max(PAGE_H).optional(),
    })
    .refine((c) => Object.keys(c).length > 0, { message: "changes must contain at least one field" }),
});
export type UpdateElementArgs = z.infer<typeof UpdateElementInput>;
export type ElementChanges = UpdateElementArgs["changes"];

export const CreatePageInput = z.object({
  title: z.string().max(120).optional().describe("Optional heading placed at the top of the new page."),
});
export type CreatePageArgs = z.infer<typeof CreatePageInput>;

export const SearchDocumentInput = z.object({
  query: z.string().min(2).max(200).describe("Keywords to look for in the document."),
  document: z.string().optional().describe("Document ref such as d1. Optional when only one is attached."),
  limit: z.number().int().min(1).max(8).optional(),
});

export const ReadDocumentInput = z.object({
  document: z.string().optional().describe("Document ref such as d1. Optional when only one is attached."),
  from_page: z.number().int().min(1),
  to_page: z.number().int().min(1).optional().describe("Inclusive. At most 6 pages per call."),
});

/** JSON Schema for an OpenAI-style tool definition (without the $schema key). */
export function toolParameters(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

// ─── Operations streamed from the agent to the client ───────────────────────

export type AgentOp =
  | { op: "add"; ref: string; page: string; spec: ElementSpec }
  | { op: "update"; id: string; changes: ElementChanges }
  | { op: "create_page"; ref: string; title?: string };
