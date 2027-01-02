import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { currentUser } from "@/lib/current-user";
import { db } from "@/db";
import { agentDocuments, notebooks } from "@/db/schema";
import { AGENT_LIMITS, type AgentEvent } from "@/lib/agent/events";
import { pickAgentModel } from "@/lib/agent/models";
import { AgentError, aiConfigured } from "@/lib/agent/llm";
import { runAgent, type AgentDoc } from "@/lib/agent/run";

// Streaming response: the run itself is capped at AGENT_LIMITS.deadlineMs
export const maxDuration = 120;
export const dynamic = "force-dynamic";

const Body = z.object({
  notebookId: z.string().min(1).max(100),
  mode: z.enum(["chat", "write"]),
  model: z.string().max(100).optional(),
  message: z.string().trim().min(1).max(AGENT_LIMITS.maxMessageChars),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(6000) }))
    .max(40),
  pageSummary: z.string().max(AGENT_LIMITS.maxContextChars),
  elementIds: z.array(z.string().max(20)).max(300),
  documentIds: z.array(z.string().max(100)).max(5),
});

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  if (!aiConfigured()) {
    return NextResponse.json(
      { message: "AI is not configured. Add AI_BASE_URL and AI_API_KEY to .env (deploy the AI card in CloudHike)." },
      { status: 503 }
    );
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid request." }, { status: 400 });
  }
  const body = parsed.data;

  // The user must own the notebook, and every document must belong to it
  const [notebook] = await db
    .select({ id: notebooks.id })
    .from(notebooks)
    .where(and(eq(notebooks.id, body.notebookId), eq(notebooks.userId, user.id)));
  if (!notebook) return NextResponse.json({ message: "Not found" }, { status: 404 });

  const rows = body.documentIds.length
    ? await db
        .select()
        .from(agentDocuments)
        .where(
          and(
            inArray(agentDocuments.id, body.documentIds),
            eq(agentDocuments.userId, user.id),
            eq(agentDocuments.notebookId, body.notebookId)
          )
        )
    : [];
  const docs: AgentDoc[] = rows.map((d, i) => ({ ref: `d${i + 1}`, name: d.name, pages: d.pages }));

  const timeout = AbortSignal.timeout(AGENT_LIMITS.deadlineMs);
  const signal = AbortSignal.any([request.signal, timeout]);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: AgentEvent) => {
        try { controller.enqueue(encoder.encode(JSON.stringify(e) + "\n")); } catch { /* client went away */ }
      };

      try {
        await runAgent(
          {
            model: pickAgentModel(body.model),
            mode: body.mode,
            message: body.message,
            history: body.history,
            pageSummary: body.pageSummary,
            elementIds: body.elementIds,
            docs,
          },
          emit,
          signal
        );
      } catch (err) {
        if (timeout.aborted) {
          emit({ t: "done", turns: 0, stopped: "timeout" });
        } else if (request.signal.aborted) {
          /* user pressed Stop: nothing to report */
        } else if (err instanceof AgentError) {
          emit({ t: "error", v: err.message });
        } else {
          console.error("[agent]", err);
          emit({ t: "error", v: "Something went wrong while running the agent." });
        }
      } finally {
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
