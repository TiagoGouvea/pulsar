import path from "node:path";
import { createHash } from "node:crypto";
import { atomicJson, EventStore } from "./state/store.js";
import { Budget } from "./state/budget.js";
import { configSchema, planSchema, resolvePolicy } from "./config/schema.js";
import { consolidate, type Assessment } from "./comparison.js";

const questions = [
  "Em qual versão foi mais fácil concluir o fluxo proposto?",
  "Qual apresentou o resultado mais correto e completo?",
  "Qual explicou melhor números, estados e mensagens?",
  "Qual funcionou melhor com poucos dados, ausência de dados e erro?",
  "Qual escolheria para continuar usando e o que corrigiria?",
];

/** Exercises control flow without calling providers or changing application code. */
export function simulate(store: EventStore, rawConfig: unknown, rawPlan: unknown) {
  const config = configSchema.parse(rawConfig);
  const plan = planSchema.parse(rawPlan);
  const protocolHash = createHash("sha256").update(JSON.stringify({ config, plan })).digest("hex");
  const existing = store.events.find(event => event.type === "simulation.started");
  if (existing && existing.payload.protocolHash !== protocolHash) throw new Error("Protocolo da simulação mudou. Use outra execução.");
  store.append("simulation.started", { protocolHash, simulated: true }, "simulation:start");
  const budget = new Budget(store, BigInt(config.budget.limitMicros));
  const completed = new Set<string>();
  const pending = [...plan.tasks];
  const comparisons = [];
  while (pending.length) {
    const index = pending.findIndex(task => task.dependencies.every(dep => completed.has(dep)));
    if (index < 0) throw new Error("Tarefas sem dependências resolvidas.");
    const [task] = pending.splice(index, 1);
    if (!task) throw new Error("Tarefa ausente.");
    const policy = resolvePolicy(config, "implementer", task.stageId, task.id);
    const participants = [...policy.models, ...policy.judges];
    if (participants.some(alias => config.models[alias]?.adapter !== "fake")) throw new Error("A simulação exige adapters fake para todos os participantes.");
    const candidates = policy.models.map((model, i) => ({ id: `${task.id}-candidate-${i + 1}`, model }));
    for (const candidate of candidates) {
      const callId = `${candidate.id}:implementation`;
      budget.reserve(callId, "0");
      store.append("call.completed", { callId, taskId: task.id, candidateId: candidate.id, model: candidate.model, role: "implementer", simulated: true }, `call:${callId}`);
      budget.settle(callId, "0", "Executor simulado");
      store.append("reflection.collected", { taskId: task.id, candidateId: candidate.id, purpose: "reflection", contextMode: "same_session", simulated: true, missingInformation: [], learned: [], errors: [], improvements: [] }, `reflection:${candidate.id}`);
    }
    if (policy.mode === "compare") {
      const assessments: Assessment[] = policy.judges.map(judge => ({ judge, candidates: candidates.map(c => ({ id: c.id, eligible: true, findings: [] })), preference: candidates[0]?.id ?? null, reason: "Veredito sintético para testar o fluxo de decisão." }));
      const result = consolidate(candidates.map(c => c.id), assessments);
      const comparison = { id: task.id, simulated: true, candidates, result, questions, options: ["A", "B", "empate", "nenhuma", "nao_avaliado"] };
      atomicJson(path.join(store.directory, "comparisons", task.id, "comparison.json"), comparison);
      store.append("comparison.prepared", { comparisonId: task.id, preference: result.preference, simulated: true }, `comparison:${task.id}`);
      comparisons.push(comparison);
    }
    completed.add(task.id);
  }
  const state = { phase: "simulation_awaiting_human", simulated: true, protocolHash, tasks: [...completed], comparisons: comparisons.map(c => c.id), budget: budget.summary() };
  store.snapshot(state);
  return state;
}
