import type { AgentSession } from "@earendil-works/pi-coding-agent";

export const MAX_OUTPUT_TOKENS = 8192;

export function providerRejected(error: unknown): boolean {
  return /\b(?:401|402|403)\s*[: ]|requires more credits|insufficient (?:credits|funds)|invalid api key|credit limit/i.test(error instanceof Error ? error.message : String(error));
}

/** Apply to every turn, final-response recovery and reflection in this session. */
export function boundProviderRequests(session: { agent: Pick<AgentSession["agent"], "streamFunction">; settingsManager: Pick<AgentSession["settingsManager"], "setRetryEnabled"> }, outputLimit: () => number = () => MAX_OUTPUT_TOKENS) {
  const stream = session.agent.streamFunction;
  session.agent.streamFunction = (model, context, options) => stream(model, context, {
    ...options, maxTokens: Math.min(options?.maxTokens ?? MAX_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS, outputLimit()),
  });
  // Provider rejection must return control to the harness instead of SDK retry loops.
  session.settingsManager.setRetryEnabled(false);
}


/** A judgment must not compact-and-retry or continue past its first response. */
export function boundJudgeSession(session: {
  agent: Pick<AgentSession["agent"], "finishTurn">;
  setAutoCompactionEnabled: AgentSession["setAutoCompactionEnabled"];
}) {
  session.setAutoCompactionEnabled(false);
  const previous = session.agent.finishTurn;
  session.agent.finishTurn = async (turn, signal) => {
    await previous?.(turn, signal);
    return { action: "end" };
  };
}


/** Use reasoning-off only when the provider catalog supports it. */
export function judgeThinkingLevel(model: { reasoning: boolean; thinkingLevelMap?: { off?: string | null } }): "off" | "low" {
  return model.reasoning && model.thinkingLevelMap?.off === null ? "low" : "off";
}
