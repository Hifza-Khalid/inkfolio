/** Models offered in the agent panel. Ids are CloudHike AI model names. */
export const AGENT_MODELS = [
  { id: "~anthropic/claude-haiku-latest", label: "Claude Haiku", hint: "Fast, default" },
  { id: "~anthropic/claude-sonnet-latest", label: "Claude Sonnet", hint: "Smarter, slower" },
] as const;

export type AgentModelId = (typeof AGENT_MODELS)[number]["id"];

export const DEFAULT_AGENT_MODEL: AgentModelId = AGENT_MODELS[0].id;

/** Only allow models from the list, whatever the browser sends. */
export function pickAgentModel(id: unknown): AgentModelId {
  return AGENT_MODELS.some((m) => m.id === id) ? (id as AgentModelId) : DEFAULT_AGENT_MODEL;
}
