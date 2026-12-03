import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { configSchema, planSchema } from "./config/schema.js";
import { Budget } from "./state/budget.js";
import { eventSchema, type EventStore } from "./state/store.js";
import { taskProgress } from "./task-progress.js";

export function activeStage(root: string) {
  const plan = planSchema.parse(JSON.parse(readFileSync(path.join(root, "plan.json"), "utf8")));
  const stages = [...new Set(plan.tasks.map(task => task.stageId))];
  if (stages.length !== 1) throw new Error("O plano ativo deve conter exatamente uma etapa. Históricos anteriores usam arquivos separados.");
  const stageId = stages[0];
  if (!stageId) throw new Error("Etapa ativa ausente.");
  return { plan, stageId, directory: stageDirectory(root, stageId) };
}

export function stageDirectory(root: string, stageId: string) {
  if (!/^[\w-]+$/.test(stageId)) throw new Error("Identificador de etapa inválido.");
  return path.join(root, ".harness", "runs", stageId);
}

/** Read projections and the authoritative ledger without opening a writer or reserving funds. */
export function stageStatus(root: string, requestedStage?: string) {
  const active = activeStage(root);
  const stageId = requestedStage ?? active.stageId;
  const directory = stageDirectory(root, stageId);
  const configFile = stageId === active.stageId ? path.join(root, "harness.config.json") : path.join(root, "stages", stageId, "harness.config.json");
  if (!existsSync(configFile)) throw new Error("Etapa desconhecida: não há configuração arquivada.");
  const config = configSchema.parse(JSON.parse(readFileSync(configFile, "utf8")));
  const eventsFile = path.join(directory, "events.jsonl");
  const events = existsSync(eventsFile) ? readFileSync(eventsFile, "utf8").split("\n").filter(Boolean).map(line => eventSchema.parse(JSON.parse(line))) : [];
  const stateFile = path.join(directory, "state.json");
  const snapshot = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) as { value?: Record<string, unknown> } : {};
  const state = snapshot.value ?? { phase: "preparation" };
  const budget = new Budget({ events, directory } as EventStore, BigInt(config.budget.limitMicros));
  const requestUsage = events.filter(event => event.type === "call.request_usage");
  const byModelAndPhase: Record<string, { requests: number; estimatedUsd: number; missingCost: number; input: number; output: number; cacheRead: number; cacheWrite: number }> = {};
  for (const event of requestUsage) {
    const p = event.payload;
    const key = `${String(p.alias)}:${String(p.phase)}`;
    const group = byModelAndPhase[key] ??= { requests: 0, estimatedUsd: 0, missingCost: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    group.requests++;
    if (typeof p.estimatedCostUsd === "number") group.estimatedUsd += p.estimatedCostUsd;
    else group.missingCost++;
    const tokens = p.tokens as Record<string, unknown> | undefined;
    for (const token of ["input", "output", "cacheRead", "cacheWrite"] as const) {
      const value = tokens?.[token];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) group[token] += value;
    }
  }
  return { ...state, stageId, events: events.length, limitMicros: config.budget.limitMicros, budget: budget.summary(), productiveEstimates: budget.recordedEstimates(), requestUsageEstimates: byModelAndPhase, ...(stageId === active.stageId ? { execution: config.execution, progress: taskProgress(root, active.plan.tasks, new Set(events.filter(event => event.type === "task.accepted").map(event => String(event.payload.taskId)))), acceptedTasks: events.filter(event => event.type === "task.accepted").map(event => event.payload.taskId) } : {}) };
}
