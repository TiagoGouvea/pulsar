import { test } from "node:test";
import assert from "node:assert/strict";
import { configSchema, resolvePolicy } from "../src/config/schema.js";
import { taskRoundCost, remainingTaskCostReport } from "../src/task-cost.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EventStore } from "../src/state/store.js";
import { Budget } from "../src/state/budget.js";

await test("initial comparison includes both implementers, judges and auxiliary margins", () => {
  const models = Object.fromEntries([["a", "1500000"], ["b", "2000000"], ["j1", "400000"], ["j2", "400000"]].map(([alias, reservationMicros]) => [String(alias), { adapter: "pi", modelId: String(alias), family: String(alias), reservationMicros }]));
  const config = configSchema.parse({ schemaVersion: 1, project: { id: "app", workspace: "../app" }, models, roles: { implementer: { mode: "compare", models: ["a", "b"], judges: ["j1", "j2"] } }, budget: { limitMicros: "16000000" } });
  const cost = taskRoundCost(config, resolvePolicy(config, "implementer", "3-insights", "dashboard"));
  assert.equal(cost.primary, 4300000n);
  assert.equal(cost.auxiliary, 400000n);
  assert.equal(cost.required, 4700000n);
  assert.equal(cost.repairAndRejudge, 1350000n);
});

await test("continuation prices only B and judges, explains operator action and suggests the exact missing funds", () => {
  const root = mkdtempSync(path.join(tmpdir(), "continuation-cost-"));
  const store = new EventStore(root);
  try {
    const models = Object.fromEntries([["a", "700000"], ["b", "700000"], ["j1", "100000"], ["j2", "200000"]].map(([alias, reservationMicros]) => [String(alias), { adapter: "pi", modelId: String(alias), family: String(alias), reservationMicros }]));
    const config = configSchema.parse({ schemaVersion: 1, project: { id: "app", workspace: "../app" }, models, roles: { implementer: { mode: "compare", models: ["a", "b"], judges: ["j1", "j2"] } }, budget: { limitMicros: "6550000" } });
    const policy = resolvePolicy(config, "implementer", "4-test", "like");
    new Budget(store, 6550000n).reserve("past", "5750000");
    const report = remainingTaskCostReport(store, config, policy, "like", ["B"], "CI=1 yarn harness resume like");
    assert.equal(report.requiredMicros, "1300000");
    assert.equal(report.availableMicros, "800000");
    assert.equal(report.additionalMicros, "500000");
    assert.equal(report.proposedLimitMicros, "7050000");
    assert.equal(report.affordable, false);
    assert.match(report.message, /👤 Você precisa decidir se autoriza acrescentar US\$ 0\.50/);
    assert.match(report.message, /novo teto proposto: US\$ 7\.05/);
    assert.match(report.message, /budget add 0.50\nCI=1 yarn harness resume like/);
    assert.doesNotMatch(report.message, /candidato A/);
    config.budget.limitMicros = "7050000";
    const funded = remainingTaskCostReport(store, config, policy, "like", ["B"]);
    assert.equal(funded.affordable, true);
    assert.match(funded.message, /👤 Você precisa iniciar a continuação/);
    assert.match(funded.message, /não é necessário aumentar o teto/);
    assert.doesNotMatch(funded.message, /budget add/);
    assert.equal(store.events.length, 1);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});
