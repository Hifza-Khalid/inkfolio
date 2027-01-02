import type { AgentOp } from "@/lib/notebooks/elements";

/** One line of the NDJSON stream returned by POST /api/agent. */
export type AgentEvent =
  | { t: "status"; v: string }
  | { t: "text"; v: string }
  | { t: "step"; label: string; ok: boolean }
  | { t: "op"; op: AgentOp }
  | { t: "done"; turns: number; stopped?: "max_turns" | "timeout" }
  | { t: "error"; v: string };

export type AgentMode = "chat" | "write";

/** Hard limits, enforced on the server. */
export const AGENT_LIMITS = {
  maxTurns: 6,            // model calls per message (tool round-trips included)
  maxToolCallsPerTurn: 8,
  maxOps: 30,             // elements / updates / pages proposed per message
  maxPages: 3,
  deadlineMs: 90_000,     // whole run
  maxHistory: 14,         // previous messages sent to the model
  maxMessageChars: 4000,
  maxContextChars: 7000,
  inlineDocChars: 12_000, // documents this small are sent whole instead of searched
} as const;
