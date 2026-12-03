import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { taskSchema } from "./config/schema.js";

const weightsSchema = z.object({ schemaVersion: z.literal(1), stageId: z.string(), tasks: z.array(z.object({ taskId: z.string(), weightPercent: z.number().int().positive().max(100), reason: z.string().min(1) })) });

/** Scope weights, never an estimate of elapsed time or self-reported completion. */
export function taskProgress(root: string, tasks: z.infer<typeof taskSchema>[], accepted: ReadonlySet<string>) {
  const stageId = tasks[0]?.stageId;
  if (!stageId || tasks.some(task => task.stageId !== stageId)) throw new Error("Progresso exige tarefas de uma única etapa.");
  let source: "plan" | "planning-metadata" | "equal-legacy" = tasks.every(task => task.weightPercent !== undefined) ? "plan" : "equal-legacy";
  let weights = tasks.map(task => ({ taskId: task.id, weightPercent: task.weightPercent ?? 100 / tasks.length }));
  const file = path.join(root, "stages", stageId, "task-weights.json");
  if (source === "equal-legacy" && existsSync(file)) {
    const saved = weightsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    if (saved.stageId !== stageId) throw new Error("Pesos pertencem a outra etapa.");
    weights = saved.tasks; source = "planning-metadata";
  }
  if (new Set(weights.map(task => task.taskId)).size !== tasks.length || weights.length !== tasks.length || weights.some(weight => !tasks.some(task => task.id === weight.taskId)) || Math.abs(weights.reduce((sum, task) => sum + task.weightPercent, 0) - 100) > 1e-8) throw new Error("Pesos devem cobrir exatamente as tarefas da etapa e somar 100%.");
  const entries = tasks.map(task => ({ taskId: task.id, title: task.title, weightPercent: weights.find(weight => weight.taskId === task.id)?.weightPercent ?? 0, accepted: accepted.has(task.id) }));
  return { basis: "accepted-planned-scope", source, acceptedPercent: entries.filter(task => task.accepted).reduce((sum, task) => sum + task.weightPercent, 0), acceptedTasks: entries.filter(task => task.accepted).length, totalTasks: entries.length, tasks: entries };
}
