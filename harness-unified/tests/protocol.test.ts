import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeBudgetChanges, withoutTimeouts } from "../src/protocol.js";

await test("only judge reservation increases are migratable; coder caps, model identity, task and lower caps remain pinned", () => {
  const initial = { base: "base", task: { criteria: ["sample size"] }, models: { coder: { modelId: "model", timeoutMinutes: 30, reservationMicros: "700000" }, judge: { modelId: "haiku", timeoutMinutes: 5, reservationMicros: "100000" } } };
  const raised = { ...initial, models: { ...initial.models, judge: { ...initial.models.judge, reservationMicros: "200000" } } };
  assert.deepEqual(judgeBudgetChanges(initial, raised, ["judge"]), [{ alias: "judge", fromMicros: "100000", toMicros: "200000" }]);
  assert.equal(judgeBudgetChanges(raised, initial, ["judge"]), null);
  assert.equal(judgeBudgetChanges(initial, { ...raised, task: { criteria: ["other"] } }, ["judge"]), null);
  assert.equal(judgeBudgetChanges(initial, { ...raised, models: { ...raised.models, judge: { ...raised.models.judge, modelId: "other" } } }, ["judge"]), null);
  assert.equal(judgeBudgetChanges(initial, { ...raised, models: { ...raised.models, coder: { ...raised.models.coder, reservationMicros: "800000" } } }, ["judge"]), null);
});

await test("resume permits only a timeout change and preserves model and budget identity", () => {
  const initial = { base: "base", branch: "3-insights", task: { criteria: ["sample size"] }, models: { coder: { modelId: "qwen", timeoutMinutes: 20, reservationMicros: "1500000" } } };
  const changed = { ...initial, models: { coder: { ...initial.models.coder, timeoutMinutes: 30 } } };
  assert.deepEqual(withoutTimeouts(initial), withoutTimeouts(changed));
  assert.equal(initial.models.coder.timeoutMinutes, 20);
  assert.notDeepEqual(withoutTimeouts(initial), withoutTimeouts({ ...changed, models: { coder: { ...changed.models.coder, modelId: "other" } } }));
  assert.notDeepEqual(withoutTimeouts(initial), withoutTimeouts({ ...changed, models: { coder: { ...changed.models.coder, reservationMicros: "2000000" } } }));
  assert.notDeepEqual(withoutTimeouts(initial), withoutTimeouts({ ...changed, task: { criteria: ["different"] } }));
});
