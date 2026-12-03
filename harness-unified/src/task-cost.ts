import type { HarnessConfig, resolvePolicy } from "./config/schema.js";
import { Budget, formatBudgetUsd } from "./state/budget.js";
import type { EventStore } from "./state/store.js";
import { allocateJudgeBudgets } from "./judge-packet.js";
import { correctionLimits } from "./repair.js";

export function taskRoundCost(config: HarnessConfig, policy: ReturnType<typeof resolvePolicy>) {
  const aliases = [...policy.models, ...policy.judges];
  const primary = aliases.reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0"), 0n);
  const auxiliary = aliases.reduce((sum, alias) => sum + (config.models[alias]?.adapter === "pi" ? 100000n : 0n), 0n);
  const judges = policy.judges.reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0") + (config.models[alias]?.adapter === "pi" ? 100000n : 0n), 0n);
  const repair = policy.models.reduce((max, alias) => { const cost = BigInt(correctionLimits(config, alias).reservationMicros); return cost > max ? cost : max; }, 0n);
  return { primary, auxiliary, required: primary + auxiliary, repairAndRejudge: repair + 100000n + judges };
}

/** Price only the implementations still missing and their mandatory judges. */
export function remainingTaskCostReport(store: EventStore, config: HarnessConfig, policy: ReturnType<typeof resolvePolicy>, taskId: string, pendingCandidateIds: string[], resumeCommand = `yarn harness resume ${taskId}`) {
  const implementers = pendingCandidateIds.map(id => {
    const alias = /^[A-Z]$/.test(id) ? policy.models[id.charCodeAt(0) - 65] : undefined;
    if (!alias) throw new Error("Candidato pendente não configurado.");
    return { alias, label: `candidato ${id}` };
  });
  const actors = [...implementers, ...policy.judges.map(alias => ({ alias, label: "julgador" }))];
  const primary = actors.reduce((sum, actor) => sum + BigInt(config.models[actor.alias]?.reservationMicros ?? "0"), 0n);
  const auxiliary = actors.reduce((sum, actor) => sum + (config.models[actor.alias]?.adapter === "pi" ? 100000n : 0n), 0n);
  const required = primary + auxiliary;
  const available = BigInt(new Budget(store, BigInt(config.budget.limitMicros)).summary().availableMicros);
  const additional = required > available ? required - available : 0n;
  const proposedLimit = BigInt(config.budget.limitMicros) + additional;
  const budgetCommand = additional > 0n ? `yarn harness budget add ${formatBudgetUsd(additional).replace("US$ ", "")}` : undefined;
  return {
    affordable: additional === 0n,
    requiredMicros: String(required), availableMicros: String(available), additionalMicros: String(additional), proposedLimitMicros: String(proposedLimit),
    message: [
      `Falta implementar ${pendingCandidateIds.join(", ")} e executar ${policy.judges.length} ${policy.judges.length === 1 ? "julgamento" : "julgamentos"}. Os candidatos já validados serão reaproveitados.`,
      ...actors.map(({ alias, label }) => `${label} · ${config.models[alias]?.modelId ?? alias}: reserva ${formatBudgetUsd(BigInt(config.models[alias]?.reservationMicros ?? "0") + (config.models[alias]?.adapter === "pi" ? 100000n : 0n))}, incluindo margem auxiliar.`),
      `Reserva planejada restante: ${formatBudgetUsd(required)} · disponível: ${formatBudgetUsd(available)} · adicional necessário: ${formatBudgetUsd(additional)}.`,
      `Teto atual da etapa: ${formatBudgetUsd(BigInt(config.budget.limitMicros))}${additional > 0n ? ` · novo teto proposto: ${formatBudgetUsd(proposedLimit)}` : ""}.`,
      "A reserva inclui reflexões/recuperação; não é previsão de cobrança nem inclui correções extras.",
      "",
      additional > 0n
        ? `👤 Você precisa decidir se autoriza acrescentar ${formatBudgetUsd(additional)} ao teto. Se concordar, execute os dois comandos abaixo; o segundo inicia chamadas a modelos:\n${budgetCommand}\n${resumeCommand}\n\n👤 Se não quiser autorizar agora, pode encerrar. O trabalho está salvo; nada continuará sozinho.`
        : `👤 Você precisa iniciar a continuação para executar os modelos pendentes. O saldo basta; não é necessário aumentar o teto. Execute:\n${resumeCommand}\n\nO trabalho está salvo; nada continuará sozinho.`,
    ].join("\n"),
  };
}

export function taskCostReport(store: EventStore, config: HarnessConfig, policy: ReturnType<typeof resolvePolicy>, taskId: string, judgesOnly = false) {
  const cost = taskRoundCost(config, policy);
  const budget = new Budget(store, BigInt(config.budget.limitMicros));
  const summary = budget.summary();
  const available = BigInt(summary.availableMicros);
  let judgeAllocations: bigint[] = [];
  let judgeAllocationError = "";
  try { judgeAllocations = allocateJudgeBudgets(String(available), policy.judges.map(alias => config.models[alias]?.reservationMicros ?? "0")); }
  catch (error) { judgeAllocationError = String(error); }
  const judgePrimary = judgeAllocations.length ? judgeAllocations.reduce((sum, amount) => sum + amount, 0n) : policy.judges.reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0"), 0n);
  if (judgesOnly) return { affordable: !judgeAllocationError && available >= judgePrimary, message: [
    `Retomada financeira · ${taskId} · implementação preservada · ${policy.judges.length} julgadores`,
    ...policy.judges.map((alias, index) => `${alias}: reserva ${formatBudgetUsd(judgeAllocations[index] ?? BigInt(config.models[alias]?.reservationMicros ?? "0"))}, até o máximo configurado.`),
    ...(judgeAllocationError ? [judgeAllocationError] : []),
    `Reserva essencial para os julgamentos: ${formatBudgetUsd(judgePrimary)} · disponível: ${formatBudgetUsd(available)} · adicional necessário: ${formatBudgetUsd(judgePrimary > available ? judgePrimary - available : 0n)}.`,
    "Julgamentos usam pacote de evidências imutável e ferramentas desativadas. Reflexões/recuperações só usam saldo que não comprometa julgamentos pendentes.",
    "A prévia considera todos os julgadores; pareceres válidos em cache podem reduzir a reserva. Não é cobrança confirmada.",
  ].join("\n") };
  return { affordable: available >= cost.required, message: [
    `Planejamento financeiro · ${taskId} · ${policy.models.length} implementadores · ${policy.judges.length} julgadores`,
    ...[...policy.models, ...policy.judges].map(alias => `${alias}: ${config.models[alias]?.modelId} · reserva ${formatBudgetUsd(BigInt(config.models[alias]?.reservationMicros ?? "0"))}`),
    `Primeira rodada: ${formatBudgetUsd(cost.required)} (chamadas ${formatBudgetUsd(cost.primary)} + margem para reflexões/recuperação ${formatBudgetUsd(cost.auxiliary)}).`,
    `Teto: ${formatBudgetUsd(BigInt(config.budget.limitMicros))} · disponível: ${formatBudgetUsd(available)} · adicional para a primeira rodada: ${formatBudgetUsd(cost.required > available ? cost.required - available : 0n)}.`,
    `Teto mínimo para essa rodada, preservando as reservas existentes: ${formatBudgetUsd(BigInt(summary.confirmedMicros) + BigInt(summary.reservedMicros) + cost.required)}.`,
    `Uma correção adicional seguida dos dois julgamentos pode reservar mais ${formatBudgetUsd(cost.repairAndRejudge)}. Não é garantia de conclusão nem cobrança confirmada.`,
    "Prévia conservadora de uma rodada completa; em retomadas parte da evidência pode ser reutilizada. Nenhum limite é aumentado automaticamente.",
  ].join("\n") };
}
