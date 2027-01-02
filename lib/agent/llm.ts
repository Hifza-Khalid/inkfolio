import "server-only";

/** Minimal streaming client for CloudHike AI (OpenAI Chat Completions format). */

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolDef {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export type LlmEvent =
  | { type: "text"; text: string }
  | { type: "done"; finish: string; toolCalls: ToolCall[] };

/** Error whose message is safe to show to the user. */
export class AgentError extends Error {}

const MODEL_OVERRIDES: Record<string, string | undefined> = {
  "~anthropic/claude-haiku-latest": process.env.AI_MODEL_FAST,
  "~anthropic/claude-sonnet-latest": process.env.AI_MODEL_SMART,
};

export function aiConfigured() {
  return Boolean(process.env.AI_BASE_URL && process.env.AI_API_KEY);
}

async function friendlyError(res: Response): Promise<AgentError> {
  let detail = "";
  try {
    const j = (await res.json()) as { error?: { message?: string; code?: string } };
    detail = j.error?.message ?? j.error?.code ?? "";
  } catch { /* not JSON */ }
  if (res.status === 402) return new AgentError("The AI account is out of credits or reached its spend cap.");
  if (res.status === 403) return new AgentError("AI models are not enabled for this CloudHike plan.");
  if (res.status === 429) return new AgentError("The AI service is rate limited. Try again in a moment.");
  if (res.status === 401) return new AgentError("The AI API key was rejected. Check AI_API_KEY.");
  return new AgentError(`The AI service returned ${res.status}${detail ? `: ${detail}` : ""}.`);
}

export async function* streamCompletion(opts: {
  model: string;
  messages: ChatMessage[];
  tools?: ToolDef[];
  signal: AbortSignal;
  maxTokens?: number;
}): AsyncGenerator<LlmEvent> {
  if (!aiConfigured()) {
    throw new AgentError("AI is not configured. Add AI_BASE_URL and AI_API_KEY to .env.");
  }

  const res = await fetch(`${process.env.AI_BASE_URL!.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    signal: opts.signal,
    headers: {
      authorization: `Bearer ${process.env.AI_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL_OVERRIDES[opts.model] ?? opts.model,
      messages: opts.messages,
      stream: true,
      temperature: 0.3,
      max_tokens: opts.maxTokens ?? 2000,
      ...(opts.tools?.length ? { tools: opts.tools, tool_choice: "auto" } : {}),
    }),
  });

  if (!res.ok || !res.body) throw await friendlyError(res);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const calls: Record<number, ToolCall> = {};
  let buffer = "";
  let finish = "stop";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;

        let json: {
          error?: { message?: string };
          choices?: Array<{
            finish_reason?: string | null;
            delta?: {
              content?: string | null;
              tool_calls?: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }>;
            };
          }>;
        };
        try { json = JSON.parse(data); } catch { continue; }

        if (json.error) throw new AgentError(json.error.message ?? "The AI service reported an error.");
        const choice = json.choices?.[0];
        if (!choice) continue;

        if (choice.delta?.content) yield { type: "text", text: choice.delta.content };
        for (const tc of choice.delta?.tool_calls ?? []) {
          const cur = (calls[tc.index] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
          if (tc.id) cur.id = tc.id;
          if (tc.function?.name) cur.function.name += tc.function.name;
          if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
        }
        if (choice.finish_reason) finish = choice.finish_reason;
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }

  const toolCalls = Object.keys(calls)
    .map(Number)
    .sort((a, b) => a - b)
    .map((i) => calls[i])
    .filter((c) => c.function.name);
  toolCalls.forEach((c, i) => { if (!c.id) c.id = `call_${i}`; });

  yield { type: "done", finish, toolCalls };
}
