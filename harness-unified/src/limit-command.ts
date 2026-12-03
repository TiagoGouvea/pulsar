import path from "node:path";
import { readFileSync } from "node:fs";
import { configSchema } from "./config/schema.js";
import { correctionLimits } from "./repair.js";
import { dollarsToMicros } from "./budget-command.js";
import { formatBudgetUsd } from "./state/budget.js";
import { atomicJson, EventStore } from "./state/store.js";
import { activeStage } from "./stage.js";

export type LimitScope = "primary" | "repair" | "human-revision";
/** Change only the selected actor's future limits, preserving incurred exposure. */
export function updateActorLimit(root: string, alias: string, scope: LimitScope, kind: "cost" | "time", value: string) {
  const file = path.join(root, "harness.config.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  const config = configSchema.parse(raw);
  const model = config.models[alias];
  if (!model || !["primary", "repair", "human-revision"].includes(scope) || !["cost", "time"].includes(kind)) throw new Error("Use limits set <alias> <primary|repair|human-revision> <cost|time> <valor>.");
  const before = { ...(scope === "primary" ? model : correctionLimits(config, alias, scope)) };
  const field = kind === "cost" ? "reservationMicros" : "timeoutMinutes";
  const next = kind === "cost" ? String(dollarsToMicros(value)) : Number(value);
  if ((kind === "cost" && BigInt(next) <= 0n) || (kind === "time" && (!Number.isFinite(next) || Number(next) <= 0))) throw new Error("O limite deve ser positivo; tempo em minutos.");
  if (scope === "primary") {
    if (kind === "cost") model.reservationMicros = String(next);
    else model.timeoutMinutes = Number(next);
  } else {
    config.corrections ??= { reservationMicros: "250000", timeoutMinutes: 10, models: {}, roles: {}, overrides: {} };
    const overrides = config.corrections.overrides[scope] ?? {};
    overrides[alias] = { ...overrides[alias], [field]: next };
    config.corrections.overrides[scope] = overrides;
  }
  const updated = { ...raw, models: config.models, ...(config.corrections ? { corrections: config.corrections } : {}) };
  configSchema.parse(updated);
  const store = new EventStore(activeStage(root).directory);
  try {
    const change = { alias, scope, kind, field, from: before[field], to: next, source: "operator-cli" };
    store.append("operator.limit_change_requested", change);
    atomicJson(file, updated);
    store.append("operator.limit_changed", change);
  } finally { store.close(); }
  const values = kind === "cost" ? `${formatBudgetUsd(BigInt(before.reservationMicros))} → ${formatBudgetUsd(BigInt(next))}` : `${before.timeoutMinutes} → ${next} min`;
  return `Limite de ${alias} · ${scope}: ${values}. Teto total e reservas existentes preservados. Nenhum modelo chamado.`;
}
