import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { configSchema, resolvePolicy } from "../src/config/schema.js";
import { workBudget, workBudgetReport, requireWorkBudget } from "../src/work-budget.js";
import { atomicJson, EventStore } from "../src/state/store.js";
import { Budget, BudgetShortage } from "../src/state/budget.js";

function fixture(limitMicros: string) {
  const directory = mkdtempSync(path.join(tmpdir(), "work-budget-"));
  const store = new EventStore(directory);
  const models = Object.fromEntries([["a", "700000"], ["b", "700000"], ["j1", "100000"], ["j2", "200000"]].map(([alias, reservationMicros]) => [String(alias), { adapter: "pi", modelId: String(alias), family: String(alias), reservationMicros }]));
  const config = configSchema.parse({ schemaVersion: 1, project: { id: "app", workspace: "../app" }, models, roles: { implementer: { mode: "compare", models: ["a", "b"], judges: ["j1", "j2"] } }, budget: { limitMicros } });
  const policy = resolvePolicy(config, "implementer", "stage", "feature");
  const seed = (id: string, used: number, gatesPassed = true) => {
    atomicJson(path.join(directory, "tasks/feature", id, "candidate.json"), { revision: `revision-${id}`, gatesPassed });
    for (let round = 1; round <= used; round++) store.append("candidate.repair_started", { taskId: "feature", candidateId: id, round });
  };
  return { directory, store, config, policy, seed, close: () => { store.close(); rmSync(directory, { recursive: true, force: true }); } };
}
await test("a funded correction cannot start without both subsequent judges; the proposal covers the whole remaining block", () => {
  const f = fixture("250000");
  try {
    f.seed("A", 2); f.seed("B", 1);
    const current = workBudget(f.store, f.config, f.policy, "feature");
    for (const judge of [1, 2]) atomicJson(path.join(f.directory, "tasks/feature/reviews", current.revisionSet, `judge-${judge}.json`), { judge: `j${judge}`, candidates: ["A", "B"].map(id => ({ id, eligible: false, findings: [] })), preference: null, reason: "Correction required" });
    const plan = workBudget(f.store, f.config, f.policy, "feature");
    assert.equal(plan.essentialMicros, "550000");
    assert.equal(plan.recommendedMicros, "650000");
    assert.equal(plan.additionalMicros, "400000");
    assert.throws(() => requireWorkBudget(f.store, f.config, plan), BudgetShortage);
    assert.equal(f.store.events.filter(event => event.type === "candidate.repair_started").length, 3);
    assert.equal(f.store.events.filter(event => event.type === "budget.reserved").length, 0);
    f.config.budget.limitMicros = "650000";
    const funded = workBudget(f.store, f.config, f.policy, "feature");
    requireWorkBudget(f.store, f.config, funded);
    requireWorkBudget(f.store, f.config, funded);
    assert.equal(new Budget(f.store, 650000n).summary().availableMicros, "650000");
    assert.equal(f.store.events.filter(event => event.type === "budget.work_block").length, 1);
  } finally { f.close(); }
});
await test("the optional auxiliary margin never blocks fully funded mandatory judgments and cached responses are not reserved again", () => {
  const f = fixture("300000");
  try {
    f.seed("A", 2); f.seed("B", 2);
    const plan = workBudget(f.store, f.config, f.policy, "feature");
    assert.equal(plan.essentialMicros, "300000");
    assert.equal(plan.optionalMicros, "100000");
    requireWorkBudget(f.store, f.config, plan);
    atomicJson(path.join(f.directory, "tasks/feature/reviews", plan.revisionSet, "judge-1-response.json"), { text: "saved immutable response" });
    assert.equal(workBudget(f.store, f.config, f.policy, "feature").essentialMicros, "200000");
  } finally { f.close(); }
});
await test("all candidates with failed gates and exhausted repairs require no paid judgment budget", () => {
  const f = fixture("0");
  try {
    f.seed("A", 2, false); f.seed("B", 2, false);
    const plan = workBudget(f.store, f.config, f.policy, "feature");
    assert.equal(plan.essentialMicros, "0");
    assert.equal(plan.requiresTechnicalReview, true);
    assert.match(workBudgetReport(f.config, plan).message, /nenhuma ação humana é necessária agora/);
  } finally { f.close(); }
});
