import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { HarnessConfig, resolvePolicy } from "./config/schema.js";
import { assessmentSchema } from "./comparison.js";
import { MAX_REPAIR_ROUNDS, correctionLimits, repairCount } from "./repair.js";
import { Budget, BudgetShortage, formatBudgetUsd } from "./state/budget.js";
import type { EventStore } from "./state/store.js";

type Policy = ReturnType<typeof resolvePolicy>;
export const WORK_BUDGET_VERSION = 1;

/** Maximum essential work still permitted; this is headroom, never another charge/reservation. */
export function workBudget(store: EventStore, config: HarnessConfig, policy: Policy, taskId: string, currentRepairId?: string, currentImplementationAlias?: string) {
  const taskDir = path.join(store.directory, "tasks", taskId);
  const candidates = policy.models.map((alias, index) => {
    const id = String.fromCharCode(65 + index);
    const file = path.join(taskDir, id, "candidate.json");
    const candidate = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as { revision: string; gatesPassed: boolean } : undefined;
    return { id, alias, candidate, used: Math.max(0, repairCount(store, taskId, id) - (id === currentRepairId ? 1 : 0)) };
  });
  const revisions = candidates.map(entry => ({ id: entry.id, revision: entry.candidate?.revision ?? "" }));
  const contractGates = (config.contractGates ?? []).filter(gate => gate.tasks.includes(taskId));
  const revisionSet = createHash("sha256").update(JSON.stringify(contractGates.length ? { revisions, contractGates } : revisions)).digest("hex");
  const directory = path.join(taskDir, "reviews", revisionSet);
  const assessments = policy.judges.map((alias, index) => {
    const prefix = path.join(directory, `judge-${index + 1}`);
    const file = `${prefix}.json`;
    const verdict = existsSync(file) ? assessmentSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : undefined;
    const responseSaved = existsSync(`${prefix}-response.json`) || existsSync(`${prefix}-incremental-response.json`);
    return { alias, verdict, pending: !verdict && !responseSaved };
  });
  const implementations = candidates.filter(entry => !entry.candidate && (entry.alias === currentImplementationAlias || !store.events.some(event => event.type === "call.started" && event.payload.taskId === taskId && event.payload.alias === entry.alias && event.payload.role === "implementer")));
  const corrections = candidates.map(entry => {
    const alreadyApproved = assessments.length >= 2 && assessments.every(assessment => assessment.verdict?.candidates.some(candidate => candidate.id === entry.id && candidate.eligible && candidate.findings.every(finding => finding.severity === "minor")));
    return { candidateId: entry.id, alias: entry.alias, rounds: alreadyApproved ? 0 : Math.max(0, MAX_REPAIR_ROUNDS - entry.used), perRoundMicros: correctionLimits(config, entry.alias).reservationMicros };
  });
  const judgePair = policy.judges.reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0"), 0n);
  const canReachJudgment = candidates.some(entry => entry.candidate?.gatesPassed || !entry.candidate || corrections.some(correction => correction.candidateId === entry.id && correction.rounds > 0));
  const pendingJudges = canReachJudgment ? assessments.filter(entry => entry.pending) : [];
  const initial = implementations.reduce((sum, entry) => sum + BigInt(config.models[entry.alias]?.reservationMicros ?? "0"), 0n);
  const currentJudges = pendingJudges.reduce((sum, entry) => sum + BigInt(config.models[entry.alias]?.reservationMicros ?? "0"), 0n);
  const repairRounds = corrections.reduce((sum, entry) => sum + entry.rounds, 0);
  const repair = corrections.reduce((sum, entry) => sum + BigInt(entry.rounds) * BigInt(entry.perRoundMicros), 0n);
  const futureJudgments = BigInt(repairRounds) * judgePair;
  const essential = initial + currentJudges + repair + futureJudgments;
  const optional = essential > 0n && [...policy.models, ...policy.judges].some(alias => config.models[alias]?.adapter === "pi") ? 100000n : 0n;
  const balance = new Budget(store, BigInt(config.budget.limitMicros)).summary();
  const available = BigInt(balance.availableMicros);
  const completeJudgments = assessments.length >= 2 && assessments.every(entry => entry.verdict !== undefined);
  const eligibleIds = completeJudgments ? candidates.filter(entry => entry.candidate?.gatesPassed && assessments.every(assessment => assessment.verdict?.candidates.some(candidate => candidate.id === entry.id && candidate.eligible && candidate.findings.every(finding => finding.severity === "minor")))).map(entry => entry.id) : [];
  return { version: WORK_BUDGET_VERSION, taskId, revisionSet, implementations: implementations.map(entry => entry.id), pendingJudges: pendingJudges.map(entry => entry.alias), corrections,
    eligibleIds, requiresTechnicalReview: essential === 0n && (!canReachJudgment || completeJudgments && eligibleIds.length === 0), needsOfflineRecovery: essential === 0n && canReachJudgment && !completeJudgments,
    essentialMicros: String(essential), optionalMicros: String(optional), recommendedMicros: String(essential + optional), availableMicros: balance.availableMicros,
    essentialAdditionalMicros: String(essential > available ? essential - available : 0n), additionalMicros: String(essential > available ? essential + optional - available : 0n),
    affordable: available >= essential, initialMicros: String(initial), correctionMicros: String(repair), judgmentMicros: String(currentJudges + futureJudgments) };
}

export function workBudgetMessage(plan: ReturnType<typeof workBudget>) {
  return [
    `Bloco financeiro · ${plan.taskId} · até o próximo aceite ou esgotamento das correções`,
    `Implementações pendentes: ${plan.implementations.join(", ") || "nenhuma"} · julgadores pendentes desta revisão: ${plan.pendingJudges.join(", ") || "nenhum"}.`,
    ...plan.corrections.map(entry => `${entry.candidateId}: até ${entry.rounds} correção(ões) restante(s).`),
    `Reserva essencial máxima: ${formatBudgetUsd(BigInt(plan.essentialMicros))} · margem auxiliar opcional: ${formatBudgetUsd(BigInt(plan.optionalMicros))} · disponível: ${formatBudgetUsd(BigInt(plan.availableMicros))}.`,
    `Adicional proposto para cobrir o bloco: ${formatBudgetUsd(BigInt(plan.additionalMicros))}. É exposição máxima, não previsão de cobrança.`,
    "O cálculo inclui julgamentos após cada correção possível. Rodadas dispensadas não fazem chamadas nem criam reservas. A margem auxiliar não bloqueia trabalho essencial já financiado.",
  ].join("\n");
}

export function requireWorkBudget(store: EventStore, config: HarnessConfig, plan: ReturnType<typeof workBudget>) {
  if (!plan.affordable) throw new BudgetShortage(`${workBudgetMessage(plan)}\n\n👤 Para financiar o bloco inteiro e continuar:\nyarn harness budget add ${formatBudgetUsd(BigInt(plan.additionalMicros)).replace("US$ ", "")}\nyarn harness resume ${plan.taskId}`, plan.recommendedMicros, plan.availableMicros);
  const fingerprint = createHash("sha256").update(JSON.stringify(plan)).digest("hex");
  store.append("budget.work_block", { ...plan, stageLimitMicros: config.budget.limitMicros, reserveIsHeadroom: true }, `work-budget:${fingerprint}`);
}

export function workBudgetReport(config: HarnessConfig, plan: ReturnType<typeof workBudget>, resumeCommand = `yarn harness resume ${plan.taskId}`) {
  const additional = BigInt(plan.additionalMicros);
  const proposedLimitMicros = String(BigInt(config.budget.limitMicros) + additional);
  return { affordable: plan.affordable, requiredMicros: plan.affordable ? plan.essentialMicros : plan.recommendedMicros, availableMicros: plan.availableMicros, additionalMicros: plan.additionalMicros, proposedLimitMicros,
    message: `${workBudgetMessage(plan)}\nTeto atual: ${formatBudgetUsd(BigInt(config.budget.limitMicros))} · novo teto proposto: ${formatBudgetUsd(BigInt(proposedLimitMicros))}.\n\n${plan.requiresTechnicalReview ? "🤖 Os julgamentos/gates reprovaram a entrega e as correções automáticas terminaram. O agente orquestrador deve preparar o direcionamento técnico. Aumentar o teto ou repetir resume não corrige esse bloqueio; nenhuma ação humana é necessária agora." : plan.eligibleIds.length && plan.essentialMicros === "0" ? `👤 Julgamentos concluídos; candidatos elegíveis: ${plan.eligibleIds.join(", ")}. Confira avaliacao-${plan.taskId}.md para decidir o aceite. Nenhum resume é necessário.` : plan.needsOfflineRecovery ? `👤 Recupere as respostas já pagas, sem novas chamadas:\nyarn harness resume ${plan.taskId} --recover-only` : additional > 0n ? `👤 Você precisa decidir se autoriza o adicional para o bloco completo. Se concordar:\nyarn harness budget add ${formatBudgetUsd(additional).replace("US$ ", "")}\n${resumeCommand}` : `👤 O bloco essencial cabe no saldo. Para continuar:\n${resumeCommand}`}\n\nO trabalho já concluído será reaproveitado. O teto não é aumentado automaticamente.` };
}
