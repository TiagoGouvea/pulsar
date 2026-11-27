import type { HarnessConfig, resolvePolicy } from "./config/schema.js";
import { Budget, formatBudgetUsd } from "./state/budget.js";
import type { EventStore } from "./state/store.js";
import { allocateJudgeBudgets } from "./judge-packet.js";
import { repairLimits } from "./repair.js";

export function taskRoundCost(config: HarnessConfig, policy: ReturnType<typeof resolvePolicy>) {
  const aliases = [...policy.models, ...policy.judges];
  const primary = aliases.reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0"), 0n);
  const auxiliary = aliases.reduce((sum, alias) => sum + (config.models[alias]?.adapter === "pi" ? 100000n : 0n), 0n);
  const judges = policy.judges.reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0") + (config.models[alias]?.adapter === "pi" ? 100000n : 0n), 0n);
  return { primary, auxiliary, required: primary + auxiliary, repairAndRejudge: BigInt(repairLimits.reservationMicros) + 100000n + judges };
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
