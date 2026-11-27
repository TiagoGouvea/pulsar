import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutTimeouts } from "../src/protocol.js";

await test("resume permits only a timeout change and preserves model and budget identity", () => {
  const initial = { base: "base", branch: "3-insights", task: { criteria: ["sample size"] }, models: { coder: { modelId: "qwen", timeoutMinutes: 20, reservationMicros: "1500000" } } };
  const changed = { ...initial, models: { coder: { ...initial.models.coder, timeoutMinutes: 30 } } };
  assert.deepEqual(withoutTimeouts(initial), withoutTimeouts(changed));
  assert.equal(initial.models.coder.timeoutMinutes, 20);
  assert.notDeepEqual(withoutTimeouts(initial), withoutTimeouts({ ...changed, models: { coder: { ...changed.models.coder, modelId: "other" } } }));
  assert.notDeepEqual(withoutTimeouts(initial), withoutTimeouts({ ...changed, models: { coder: { ...changed.models.coder, reservationMicros: "2000000" } } }));
  assert.notDeepEqual(withoutTimeouts(initial), withoutTimeouts({ ...changed, task: { criteria: ["different"] } }));
});
