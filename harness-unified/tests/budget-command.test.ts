import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { activeStage } from "../src/stage.js";
import { dollarsToMicros, updateBudget } from "../src/budget-command.js";
import { Budget } from "../src/state/budget.js";
import { EventStore } from "../src/state/store.js";

await test("dollar input is exact and rejects ambiguous or negative amounts", () => {
  assert.equal(dollarsToMicros("0.20"), 200000n);
  assert.equal(dollarsToMicros("24,20"), 24200000n);
  assert.equal(dollarsToMicros("0.000001"), 1n);
  for (const input of ["-1", "1e3", "NaN", "1.0000001", "1,000.00", ""]) assert.throws(() => dollarsToMicros(input));
});

await test("budget commands preserve exposure, lock against active runs and audit authorized changes", () => {
  const root = mkdtempSync(path.join(tmpdir(), "harness-budget-"));
  try {
    for (const name of ["harness.config.json", "plan.json"]) copyFileSync(path.join(import.meta.dirname, "..", name), path.join(root, name));
    const file = path.join(root, "harness.config.json");
    const limit = () => (JSON.parse(readFileSync(file, "utf8")) as { budget: { limitMicros: string } }).budget.limitMicros;
    const original = BigInt(limit());
    const directory = activeStage(root).directory;
    const store = new EventStore(directory);
    const budget = new Budget(store, original);
    budget.reserve("old-call", "1000000");
    budget.uncertain("old-call");
    assert.throws(() => updateBudget(root, "add", "1"), /gravador/);
    store.close();
    assert.match(updateBudget(root, "add", "0.20"), /disponível/);
    assert.equal(limit(), String(original + 200000n));
    updateBudget(root, "set", "2.50");
    assert.equal(limit(), "2500000");
    const saved = readFileSync(file, "utf8");
    assert.throws(() => updateBudget(root, "set", "0.99"), /reservas pendentes/);
    assert.throws(() => updateBudget(root, "add", "0"), /maior que zero/);
    assert.throws(() => updateBudget(root, "other", "1"), /Use yarn/);
    assert.equal(readFileSync(file, "utf8"), saved);
    const reopened = new EventStore(directory);
    try {
      assert.equal(new Budget(reopened, 2500000n).summary().uncertainMicros, "1000000");
      assert.equal(reopened.events.filter(event => event.type === "budget.limit_changed").length, 2);
    } finally { reopened.close(); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
