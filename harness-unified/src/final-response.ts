import path from "node:path";
import { mayReserveAuxiliary } from "./judge-packet.js";
import { providerRejected } from "./provider-policy.js";
import { Budget } from "./state/budget.js";
import { atomicJson, type EventStore } from "./state/store.js";
import { maskCheckpointText } from "./checkpoint.js";

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" ? value as Record<string, unknown> : {};

export function completionState(messages: readonly unknown[]) {
  const message = messages.map(record).filter(message => message.role === "assistant").at(-1);
  const content = message?.content;
  const text = Array.isArray(content) ? content.map(record).filter(part => part.type === "text").map(part => typeof part.text === "string" ? part.text : "").join("").trim() : "";
  const stopReason = typeof message?.stopReason === "string" ? message.stopReason : "unknown";
  const errorMessage = typeof message?.errorMessage === "string" ? maskCheckpointText(message.errorMessage).slice(0, 2000) : null;
  return { text, stopReason, errorMessage, usable: Boolean(text) && !["error", "aborted", "length", "toolUse"].includes(stopReason) };
}

type ResponseSession = {
  readonly messages: readonly unknown[];
  prompt(text: string): Promise<void>;
  setActiveToolsByName(names: string[]): void;
  getSessionStats(): { cost: number };
  subscribe(listener: () => void): () => void;
  abort(): Promise<void>;
};

export const finalResponsePrompt = "A etapa de implementação/análise terminou e as ferramentas estão desativadas. Não tente executar comandos, alterar arquivos ou refazer o trabalho. Recupere somente a resposta final solicitada na tarefa original, usando o contexto existente. Preserve o formato JSON original (incluindo o julgamento completo, caso seu papel seja judge). Para implementer, responda JSON com summary, changedFiles, testsRun e blockers. Diferencie resultados verificados de pendências; não declare sucesso sem evidência. Não produza reflexão experimental.";

/** One bounded, separately reserved attempt to obtain a usable final response. */
export async function ensureFinalResponse(options: {
  session: ResponseSession; store: EventStore; budget: Budget; callId: string; artifact: string;
  onRecoveryStart?: () => void;
  reserveFloorMicros?: string;
}) {
  const { session, store, budget, callId, artifact } = options;
  const original = completionState(session.messages);
  atomicJson(path.join(artifact, "completion-primary.json"), original);
  store.append("call.completion_observed", { callId, stopReason: original.stopReason, errorMessage: original.errorMessage, responseChars: original.text.length, usable: original.usable });
  if (original.usable) return original.text;
  if (providerRejected(original.errorMessage)) {
    store.append("response_recovery.unavailable", { callId, reason: "provider_rejected", original });
    throw new Error(`Provedor recusou a requisição (autenticação/crédito). Nenhuma recuperação paga foi iniciada. ${original.errorMessage}`);
  }

  const recoveryId = `${callId}:response-recovery`;
  const description = `Encerramento sem resposta final utilizável (stopReason=${original.stopReason}${original.errorMessage ? `; ${original.errorMessage}` : ""})`;
  try {
    if (!mayReserveAuxiliary(budget.summary().availableMicros, options.reserveFloorMicros ?? "0")) throw new Error("Saldo protegido para julgamentos obrigatórios pendentes.");
    budget.reserve(recoveryId, "50000");
  }
  catch (error) {
    store.append("response_recovery.unavailable", { callId, reason: "budget", original });
    throw new Error(`${description}. Recuperação do resumo não iniciada: orçamento disponível insuficiente para reservar US$ 0,05. Código preservado para resume.\n${maskCheckpointText(String(error))}`, { cause: error });
  }
  const costBefore = session.getSessionStats().cost;
  const start = Date.now();
  const interruption: { reason: "time" | "cost" | undefined } = { reason: undefined };
  let requested = false;
  let unsubscribe: (() => void) | undefined;
  let timer: NodeJS.Timeout | undefined;
  const interrupt = (reason: "time" | "cost") => {
    if (interruption.reason) return;
    interruption.reason = reason;
    void session.abort();
  };
  try {
    session.setActiveToolsByName([]);
    options.onRecoveryStart?.();
    store.append("response_recovery.started", { callId, recoveryId, originalStopReason: original.stopReason, timeoutMs: 60_000, reservationMicros: "50000", toolsEnabled: false });
    timer = setTimeout(() => interrupt("time"), 60_000);
    unsubscribe = session.subscribe(() => {
      if (session.getSessionStats().cost - costBefore >= 0.05) interrupt("cost");
    });
    requested = true;
    await session.prompt(finalResponsePrompt);
    const recovered = completionState(session.messages);
    atomicJson(path.join(artifact, "completion-recovery.json"), recovered);
    if (interruption.reason) throw new Error(`Limite de ${interruption.reason === "time" ? "tempo (60s)" : "custo estimado (US$ 0,05)"} da recuperação atingido.`);
    if (!recovered.usable) throw new Error(`Recuperação sem resposta utilizável (stopReason=${recovered.stopReason}${recovered.errorMessage ? `; ${recovered.errorMessage}` : ""}).`);
    store.append("response_recovery.completed", { callId, recoveryId, durationMs: Date.now() - start, estimatedCostUsd: Math.max(0, session.getSessionStats().cost - costBefore), stopReason: recovered.stopReason });
    return recovered.text;
  } catch (error) {
    const reason = interruption.reason ? `Limite de ${interruption.reason === "time" ? "tempo (60s)" : "custo estimado (US$ 0,05)"} da recuperação atingido.` : maskCheckpointText(String(error));
    atomicJson(path.join(artifact, "completion-recovery.json"), { ...completionState(session.messages), recoveryError: reason });
    store.append("response_recovery.failed", { callId, recoveryId, reason, durationMs: Date.now() - start, estimatedCostUsd: Math.max(0, session.getSessionStats().cost - costBefore) });
    throw new Error(`${description}. ${reason} Nenhuma nova implementação foi iniciada; código e checkpoint preservados.`, { cause: error });
  } finally {
    if (timer) clearTimeout(timer);
    unsubscribe?.();
    if (requested) budget.uncertain(recoveryId);
    else budget.settle(recoveryId, "0", "Falha local antes de solicitar recuperação do resumo.");
  }
}
