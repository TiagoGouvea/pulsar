import { readFileSync } from "node:fs";
import path from "node:path";
import { configSchema, planSchema } from "./config/schema.js";
import { Budget, formatBudgetUsd } from "./state/budget.js";
import { atomicJson, EventStore } from "./state/store.js";

/** Parse dollars exactly, without floating-point rounding or silent truncation. */
export function dollarsToMicros(value: string): bigint {
  if (!/^\d+(?:[.,]\d{1,6})?$/.test(value)) throw new Error("Informe dólares não negativos, com até seis casas decimais. Exemplo: 0.20.");
  const [whole = "0", fraction = ""] = value.replace(",", ".").split(".");
  return BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0"));
}

export function updateBudget(root: string, operation: string, value: string): string {
  if (operation !== "add" && operation !== "set") throw new Error("Use yarn harness budget add <dólares> ou budget set <dólares>.");
  const amount = dollarsToMicros(value);
  if (operation === "add" && amount === 0n) throw new Error("O valor a somar deve ser maior que zero.");
  const file = path.join(root, "harness.config.json");
  const plan = planSchema.parse(JSON.parse(readFileSync(path.join(root, "plan.json"), "utf8")));
  const stages = [...new Set(plan.tasks.map(task => task.stageId))];
  if (stages.length !== 1) throw new Error("O comando de orçamento exige um plano com uma única etapa.");
  const store = new EventStore(path.join(root, ".harness", "runs", String(stages[0])));
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    const config = configSchema.parse(raw);
    const previous = BigInt(config.budget.limitMicros);
    const limit = operation === "add" ? previous + amount : amount;
    const budget = new Budget(store, limit).summary();
    if (BigInt(budget.availableMicros) < 0n) throw new Error("O teto não pode ficar abaixo das cobranças conciliadas e reservas pendentes. Nenhuma alteração feita.");
    const updated = { ...raw, budget: { ...config.budget, limitMicros: String(limit) } };
    configSchema.parse(updated);
    // Record the operator's instruction before replacing the configuration.
    store.append("budget.limit_change_requested", { operation, amountMicros: String(amount), previousLimitMicros: String(previous), limitMicros: String(limit), source: "operator-cli" });
    atomicJson(file, updated);
    store.append("budget.limit_changed", { previousLimitMicros: String(previous), limitMicros: String(limit), source: "operator-cli" });
    return [
      `Teto atualizado: ${formatBudgetUsd(previous)} → ${formatBudgetUsd(limit)}.`,
      `Cobranças conciliadas: ${formatBudgetUsd(BigInt(budget.confirmedMicros))} · reservas pendentes: ${formatBudgetUsd(BigInt(budget.reservedMicros))} · disponível: ${formatBudgetUsd(BigInt(budget.availableMicros))}.`,
      "Reservas preservadas. Nenhum crédito adicionado ao provedor e nenhuma chamada a modelos iniciada.",
    ].join("\n");
  } finally { store.close(); }
}
