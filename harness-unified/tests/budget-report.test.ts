import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Budget, formatBudgetUsd } from "../src/state/budget.js";
import { atomicJson, EventStore } from "../src/state/store.js";

await test("financial block reports cap, reserves, shortfall and partial costs without changing the ledger", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-budget-report-"));
  const store = new EventStore(root);
  try {
    const budget = new Budget(store, 12_000_000n);
    budget.reserve("old", "10650000");
    budget.uncertain("old");
    store.append("call.started", { callId: "old" });
    atomicJson(path.join(root, "calls", "old", "result.json"), { usage: { cost: 2.97781016 } });
    // Do not add the same estimate twice when it appears in the event and artifact.
    store.append("call.completed", { callId: "old", usage: { cost: 2.97781016 } });
    const before = budget.summary();
    const length = store.events.length;
    assert.throws(() => budget.reserve("next", "2000000"), error => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /reservar US\$ 2\.00/);
      assert.match(error.message, /Teto: US\$ 12\.00/);
      assert.match(error.message, /Reservas pendentes: US\$ 10\.65/);
      assert.match(error.message, /Disponível para reservar: US\$ 1\.35 · faltam: US\$ 0\.65/);
      assert.match(error.message, /US\$ 2\.9778 · 1 chamada/);
      assert.match(error.message, /Reflexões não incluídas/);
      return true;
    });
    assert.deepEqual(budget.summary(), before);
    assert.equal(store.events.length, length);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});

await test("absent or malformed estimates are explicit and do not remove the budget diagnostic", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-budget-missing-"));
  const store = new EventStore(root);
  try {
    const budget = new Budget(store, 1_000_000n);
    budget.reserve("old", "1000000");
    store.append("call.started", { callId: "broken" });
    mkdirSync(path.join(root, "calls", "broken"), { recursive: true });
    writeFileSync(path.join(root, "calls", "broken", "result.json"), "{incomplete");
    assert.deepEqual(budget.recordedEstimates(), { estimatedUsd: 0, recordedCalls: 0, missingCalls: 1 });
    assert.throws(() => budget.reserve("next", "1000"), /Consumo estimado indisponível/);
    assert.equal(formatBudgetUsd(-1n), "US$ -0.000001");
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});
