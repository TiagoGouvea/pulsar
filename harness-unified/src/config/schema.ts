import { z } from "zod";

/** Infer known vendors from model IDs so family aliases cannot disguise self-review. */
function modelFamily(model: { modelId: string; family: string }) {
  const id = model.modelId.toLowerCase().replace(/^openrouter\//, "");
  for (const [pattern, family] of [[/^(google\/|gemini-)/, "google"], [/^(openai\/|gpt-)/, "openai"], [/^(anthropic\/|claude-)/, "anthropic"], [/^(deepseek\/|deepseek-)/, "deepseek"], [/^(z-ai\/|glm-)/, "zhipu"], [/^(qwen\/|qwen-)/, "qwen"], [/^(moonshotai\/|kimi-)/, "moonshot"]] as const) if (pattern.test(id)) return family;
  return model.family.trim().toLowerCase();
}

export const roles = ["planner", "testAuthor", "implementer", "functionalReviewer", "visualReviewer", "securityReviewer", "judge", "diagnostic", "testRepair", "responseFormatter", "stageAnalyst"] as const;
export const roleSchema = z.enum(roles);
const aliasList = z.array(z.string().min(1)).min(1).refine(items => new Set(items).size === items.length, "Aliases duplicados.");
export const policySchema = z.object({
  mode: z.enum(["single", "compare"]),
  models: aliasList,
  fallbackModels: z.array(z.string()).default([]),
  judges: z.array(z.string()).default([]),
  /** Judges explicitly allowed to share a family with an implementer. A recorded operator exception, never the default. */
  sameFamilyJudges: z.array(z.string()).default([]),
  humanEvaluation: z.boolean().default(false),
}).superRefine((policy, ctx) => {
  if (policy.mode === "single" && policy.models.length !== 1) ctx.addIssue({ code: "custom", message: "Modo single exige um modelo." });
  if (policy.mode === "compare" && policy.models.length < 2) ctx.addIssue({ code: "custom", message: "Comparação exige pelo menos dois modelos." });
  if (new Set(policy.judges).size !== policy.judges.length || policy.judges.some(alias => policy.models.includes(alias))) ctx.addIssue({ code: "custom", message: "Julgadores devem ser distintos e externos aos candidatos." });
});
export const taskSchema = z.object({
  id: z.string().regex(/^[\w-]+$/),
  stageId: z.string().regex(/^[\w-]+$/),
  title: z.string().min(1),
  description: z.string().min(1),
  weightPercent: z.number().int().positive().max(100).optional(),
  dependencies: z.array(z.string()).default([]),
  criteria: z.array(z.string().min(1)).min(1),
  humanQuestions: z.array(z.string().min(1)).length(5).optional(),
  requirementIds: z.array(z.string()).default([]),
  scopeExclusions: z.array(z.string()).default([]),
  contextSections: z.array(z.string()).default([]),
  sources: z.array(z.object({ path: z.string(), sha256: z.string() })).default([]),
});
export const planSchema = z.object({ schemaVersion: z.literal(1), tasks: z.array(taskSchema) }).superRefine((plan, ctx) => {
  for (const stageId of new Set(plan.tasks.map(task => task.stageId))) {
    const tasks = plan.tasks.filter(task => task.stageId === stageId);
    if (tasks.some(task => task.weightPercent !== undefined) && (tasks.some(task => task.weightPercent === undefined) || tasks.reduce((sum, task) => sum + (task.weightPercent ?? 0), 0) !== 100)) ctx.addIssue({ code: "custom", message: `Pesos de ${stageId}: todas as tarefas devem ter weightPercent e somar 100%.` });
  }
  const ids = new Set(plan.tasks.map(task => task.id));
  if (ids.size !== plan.tasks.length) ctx.addIssue({ code: "custom", message: "IDs de tarefa duplicados." });
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): void => {
    if (visiting.has(id)) throw new Error("Dependência circular.");
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dep of plan.tasks.find(task => task.id === id)?.dependencies ?? []) {
      if (!ids.has(dep)) throw new Error(`Dependência inexistente ${dep}.`);
      visit(dep);
    }
    visiting.delete(id);
    visited.add(id);
  };
  try { for (const id of ids) visit(id); }
  catch (error) { ctx.addIssue({ code: "custom", message: String(error) }); }
});
const policyMap = z.partialRecord(roleSchema, policySchema);
const correctionOverride = z.object({
  reservationMicros: z.string().regex(/^[1-9]\d*$/).optional(),
  timeoutMinutes: z.number().positive().optional(),
});
export const configSchema = z.object({
  schemaVersion: z.literal(1),
  environmentFile: z.string().optional(),
  project: z.object({ id: z.string(), workspace: z.string(), timezone: z.string().default("America/Sao_Paulo"), nodeVersion: z.string().default("22") }),
  models: z.record(z.string(), z.object({
    adapter: z.enum(["fake", "pi", "codex"]), modelId: z.string(), family: z.string(),
    provider: z.string().default("openrouter"), credentialEnv: z.string().default("OPENROUTER_API_KEY"),
    reservationMicros: z.string().regex(/^\d+$/).default("1000000"),
    timeoutMinutes: z.number().positive().default(20),
    thinkingLevel: z.enum(["off", "minimal", "low", "medium", "high", "xhigh"]).optional(),
    maxOutputTokens: z.number().int().positive().max(8192).optional(),
    reflection: z.boolean().default(true),
  })),
  roles: policyMap,
  stages: z.record(z.string(), policyMap).default({}),
  tasks: z.record(z.string(), policyMap).default({}),
  budget: z.object({ limitMicros: z.string().regex(/^\d+$/) }),
  corrections: z.object({
    reservationMicros: z.string().regex(/^[1-9]\d*$/).default("250000"),
    timeoutMinutes: z.number().positive().default(10),
    models: z.record(z.string(), correctionOverride).default({}),
    roles: z.partialRecord(z.enum(["repair", "human-revision"]), correctionOverride).default({}),
    overrides: z.partialRecord(z.enum(["repair", "human-revision"]), z.record(z.string(), correctionOverride)).default({}),
  }).optional(),
  contractGates: z.array(z.object({
    id: z.string().regex(/^[\w-]+$/), tasks: z.array(z.string()).min(1),
    requiredPaths: z.array(z.string().min(1)).default([]),
    command: z.array(z.string().min(1)).min(1),
  })).optional(),
  adrs: z.object({ applicationDirectory: z.string().min(1) }).optional(),
  execution: z.object({ allowedTaskIds: aliasList, label: z.string() }).optional(),
  /** Quick gate runs use only these Playwright projects; the listed tasks run every project. */
  e2e: z.object({ quickProjects: z.array(z.string().min(1)).min(1), fullOnTasks: z.array(z.string()).default([]) }).optional(),
}).superRefine((config, ctx) => {
  const maps = [config.roles, ...Object.values(config.stages), ...Object.values(config.tasks)];
  for (const map of maps) for (const [role, policy] of Object.entries(map)) {
    for (const alias of [...policy.models, ...policy.fallbackModels, ...policy.judges]) {
      if (!config.models[alias]) ctx.addIssue({ code: "custom", message: `Modelo desconhecido ${alias}.` });
      else if (policy.judges.includes(alias) && !policy.sameFamilyJudges.includes(alias) && [...policy.models, ...policy.fallbackModels].some(coder => { const implementer = config.models[coder]; const judge = config.models[alias]; return implementer && judge && modelFamily(implementer) === modelFamily(judge); })) ctx.addIssue({ code: "custom", message: `Julgador ${alias} deve ser de outra família dos candidatos de ${role}.` });
    }
    if (policy.mode === "compare" && policy.judges.length < (role === "implementer" ? 2 : 1)) ctx.addIssue({ code: "custom", message: `Julgadores insuficientes para ${role}.` });
  }
});
export type HarnessConfig = z.infer<typeof configSchema>;
export type Role = z.infer<typeof roleSchema>;
export function resolvePolicy(config: HarnessConfig, role: Role, stageId: string, taskId: string) {
  const policy = config.tasks[taskId]?.[role] ?? config.stages[stageId]?.[role] ?? config.roles[role];
  if (!policy) throw new Error(`Papel sem configuração ${role}.`);
  return policy;
}
