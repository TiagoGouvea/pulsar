import type { HarnessConfig } from "./config/schema.js";
import { createModelRuntime } from "./model-runtime.js";
import { judgeThinkingLevel } from "./provider-policy.js";

/** Local readiness only; a real request remains the operator's responsibility. */
export async function preflightModels(config: HarnessConfig, aliases = Object.keys(config.models)) {
  const runtime = await createModelRuntime();
  return aliases.map(alias => {
    const route = config.models[alias];
    if (!route || route.adapter !== "pi") throw new Error(`Rota API/Pi inválida para ${alias}.`);
    if (!process.env[route.credentialEnv]) throw new Error(`Credencial ausente ${route.credentialEnv}.`);
    const model = runtime.getModel(route.provider, route.modelId);
    if (!model) throw new Error(`Modelo ausente no catálogo Pi: ${route.provider}/${route.modelId}.`);
    const thinkingLevel = route.thinkingLevel ?? judgeThinkingLevel(model);
    if (model.thinkingLevelMap?.[thinkingLevel] === null) throw new Error(`Esforço ${thinkingLevel} não suportado por ${route.modelId}.`);
    return { alias, provider: route.provider, modelId: route.modelId, api: model.api, thinkingLevel, credentialConfigured: true, maxOutputTokens: route.maxOutputTokens ?? 8192, reservationMicros: route.reservationMicros, timeoutMinutes: route.timeoutMinutes, pricing: model.cost };
  });
}
