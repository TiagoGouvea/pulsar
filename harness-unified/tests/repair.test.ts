import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { claimRepairRound, repairCount, repairLimits } from "../src/repair.js";
import { EventStore } from "../src/state/store.js";
import { Budget } from "../src/state/budget.js";
import { testEvidence, weakenedTests } from "../src/test-protection.js";

await test("gate and judge corrections share two rounds across resumes and failed attempts", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-repairs-"));
  let store = new EventStore(root);
  try {
    assert.equal(claimRepairRound(store, "13000000", "statistics", "A", "gate"), 1);
    store.append("candidate.repair_failed", { taskId: "statistics", candidateId: "A", round: 1 });
    store.close();
    store = new EventStore(root);
    assert.equal(claimRepairRound(store, "13000000", "statistics", "A", "judge"), 2);
    store.close();
    store = new EventStore(root);
    assert.equal(claimRepairRound(store, "13000000", "statistics", "A", "gate"), undefined);
    assert.equal(repairCount(store, "statistics", "A"), 2);
    assert.equal(claimRepairRound(store, "13000000", "statistics", "B", "gate"), 1);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});

await test("unfunded corrections do not consume a round", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-repair-budget-"));
  const store = new EventStore(root);
  try {
    new Budget(store, 13_000_000n).reserve("prior", "12900000");
    assert.throws(() => claimRepairRound(store, "13000000", "statistics", "A", "gate"), /Orçamento insuficiente/);
    assert.equal(repairCount(store, "statistics", "A"), 0);
    assert.equal(repairLimits.reservationMicros, "250000");
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});

await test("repairs can fix unused helpers and add assertions without weakening existing ones", () => {
  const before = { "model.spec.ts": testEvidence("const unused=1; it('works', () => { expect(value).toBe(2); });") };
  const after = { "model.spec.ts": testEvidence("it('works',()=>{expect(value).toBe(2); expect(value).toBeGreaterThan(0);});") };
  assert.deepEqual(weakenedTests(before, after), []);
});

await test("repairs cannot weaken assertions, drop duplicates, delete tests or add skip/only", () => {
  const source = "it('works', () => { expect(value).toBeGreaterThan(-0.5); expect(value).toBeLessThan(0.5); });";
  const before = { "model.spec.ts": testEvidence(source) };
  assert.notDeepEqual(weakenedTests(before, { "model.spec.ts": testEvidence(source.replace("toBeGreaterThan(-0.5)", "toBeLessThan(0.5)")) }), []);
  assert.notDeepEqual(weakenedTests(before, {}), []);
  assert.notDeepEqual(weakenedTests(before, { "model.spec.ts": testEvidence(source.replace("it(", "it.skip(")) }), []);
  assert.notDeepEqual(weakenedTests(before, { "model.spec.ts": testEvidence(source.replace("it(", "it.only(")) }), []);
  const duplicated = { "model.spec.ts": testEvidence("expect(value).toBe(1); expect(value).toBe(1);") };
  assert.notDeepEqual(weakenedTests(duplicated, { "model.spec.ts": testEvidence("expect(value).toBe(1);") }), []);
});
