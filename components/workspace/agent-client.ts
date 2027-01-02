import type { AgentEvent, AgentMode } from "@/lib/agent/events";

export interface AgentRequest {
  notebookId: string;
  mode: AgentMode;
  model: string;
  message: string;
  history: { role: "user" | "assistant"; content: string }[];
  pageSummary: string;
  elementIds: string[];
  documentIds: string[];
}

/** POST to /api/agent and call `onEvent` for every NDJSON line as it arrives. */
export async function streamAgent(body: AgentRequest, signal: AbortSignal, onEvent: (e: AgentEvent) => void) {
  const res = await fetch("/api/agent", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok || !res.body) {
    const j = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(j?.message ?? `Request failed (${res.status}).`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      try { onEvent(JSON.parse(line) as AgentEvent); } catch { /* ignore a malformed line */ }
    }
  }
}

export interface AgentDocMeta {
  id: string;
  name: string;
  pageCount: number;
  charCount: number;
}

export async function listDocuments(notebookId: string): Promise<AgentDocMeta[]> {
  const res = await fetch(`/api/agent/documents?notebookId=${encodeURIComponent(notebookId)}`);
  return res.ok ? ((await res.json()) as AgentDocMeta[]) : [];
}

export async function uploadDocument(notebookId: string, file: File): Promise<AgentDocMeta> {
  const form = new FormData();
  form.append("file", file);
  form.append("notebookId", notebookId);
  const res = await fetch("/api/agent/documents", { method: "POST", body: form });
  const j = (await res.json().catch(() => null)) as (AgentDocMeta & { message?: string }) | null;
  if (!res.ok || !j) throw new Error(j?.message ?? "Upload failed.");
  return j;
}

export async function deleteDocument(id: string) {
  await fetch(`/api/agent/documents?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}
