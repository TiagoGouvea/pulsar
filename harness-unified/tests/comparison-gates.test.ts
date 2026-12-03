import { test } from "node:test";
import assert from "node:assert/strict";
import { applyGateEligibility, type Assessment } from "../src/comparison.js";

const candidates = [{ id: "A", gatesPassed: true }, { id: "B", gatesPassed: false }];
const assessed: Assessment = { judge: "judge-2", candidates: [{ id: "A", eligible: true, findings: [{ criterion: "isolation", severity: "major", evidence: "repository.ts", description: "Missing session guard" }] }, { id: "B", eligible: true, findings: [] }], preference: "B", reason: "Original model reason" };

await test("an invented approval of an excluded candidate becomes a deterministic rejection without changing reviewed findings", () => {
  const gated = applyGateEligibility(assessed, candidates);
  assert.deepEqual(gated.discardedIds, ["B"]);
  assert.deepEqual(gated.assessment.candidates[0], assessed.candidates[0]);
  const excluded = gated.assessment.candidates[1];
  assert.ok(excluded);
  assert.equal(excluded.eligible, false);
  assert.equal(excluded.findings[0]?.severity, "blocker");
  assert.equal(gated.assessment.preference, null);
  assert.equal(assessed.candidates[1]?.eligible, true, "raw response remains untouched");
});

await test("missing reviewed candidates, duplicates and unknown identities still fail closed", () => {
  assert.throws(() => applyGateEligibility({ ...assessed, candidates: assessed.candidates.slice(1) }, candidates), /incompleto/);
  assert.throws(() => applyGateEligibility({ ...assessed, candidates: [...assessed.candidates, ...assessed.candidates] }, candidates), /incompleto/);
  assert.throws(() => applyGateEligibility({ ...assessed, candidates: [...assessed.candidates, { id: "C", eligible: true, findings: [] }] }, candidates), /incompleto/);
  assert.throws(() => applyGateEligibility({ ...assessed, preference: "C" }, candidates), /desconhecida/);
});
