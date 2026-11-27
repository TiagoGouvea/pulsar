import { test } from "node:test";
import assert from "node:assert/strict";
import { configSchema, resolvePolicy } from "../src/config/schema.js";
import { taskRoundCost } from "../src/task-cost.js";

await test("initial comparison includes both implementers, judges and auxiliary margins", () => {
  const models = Object.fromEntries([["a", "1500000"], ["b", "2000000"], ["j1", "400000"], ["j2", "400000"]].map(([alias, reservationMicros]) => [String(alias), { adapter: "pi", modelId: String(alias), family: String(alias), reservationMicros }]));
  const config = configSchema.parse({ schemaVersion: 1, project: { id: "app", workspace: "../app" }, models, roles: { implementer: { mode: "compare", models: ["a", "b"], judges: ["j1", "j2"] } }, budget: { limitMicros: "16000000" } });
  const cost = taskRoundCost(config, resolvePolicy(config, "implementer", "3-insights", "dashboard"));
  assert.equal(cost.primary, 4300000n);
  assert.equal(cost.auxiliary, 400000n);
  assert.equal(cost.required, 4700000n);
  assert.equal(cost.repairAndRejudge, 1350000n);
});
