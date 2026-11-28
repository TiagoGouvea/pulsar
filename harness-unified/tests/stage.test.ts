import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { activeStage, stageDirectory, stageStatus } from "../src/stage.js";
import { EventStore, atomicJson } from "../src/state/store.js";
import { Budget } from "../src/state/budget.js";
import { RequestUsageRecorder } from "../src/request-usage.js";
import { planSchema } from "../src/config/schema.js";

await test("new stage reads only its ledger and preserves archived costs and files byte-for-byte", () => {
  const root = mkdtempSync(path.join(tmpdir(), "stage-isolation-"));
  try {
    const config = { schemaVersion: 1, project: { id: "app", workspace: "../app" }, models: {}, roles: {}, budget: { limitMicros: "5000000" } };
    atomicJson(path.join(root, "harness.config.json"), config);
    atomicJson(path.join(root, "plan.json"), { schemaVersion: 1, tasks: [{ id: "first", stageId: "4-curadoria", title: "First", description: "Implement", criteria: ["works"] }] });
    atomicJson(path.join(root, "stages/3-insights/harness.config.json"), { ...config, budget: { limitMicros: "24200000" } });
    const oldDirectory = stageDirectory(root, "3-insights");
    const store = new EventStore(oldDirectory);
    new Budget(store, 24_200_000n).reserve("old", "24200000");
    store.snapshot({ phase: "complete" });
    store.close();
    const old = readFileSync(path.join(oldDirectory, "events.jsonl"), "utf8");
    const active = stageStatus(root);
    assert.equal(active.stageId, "4-curadoria");
    assert.equal(active.budget.availableMicros, "5000000");
    assert.equal(active.events, 0);
    assert.equal(existsSync(stageDirectory(root, "4-curadoria")), false);
    const historical = stageStatus(root, "3-insights");
    assert.equal(historical.budget.reservedMicros, "24200000");
    assert.equal(historical.budget.availableMicros, "0");
    assert.equal(readFileSync(path.join(oldDirectory, "events.jsonl"), "utf8"), old);
    assert.throws(() => stageDirectory(root, "../escape"), /inválido/);
    const plan = planSchema.parse(JSON.parse(readFileSync(path.join(root, "plan.json"), "utf8")));
    const firstTask = plan.tasks[0];
    assert.ok(firstTask);
    plan.tasks.push({ ...firstTask, id: "other", stageId: "another" });
    atomicJson(path.join(root, "plan.json"), plan);
    assert.throws(() => activeStage(root), /exatamente uma etapa/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

await test("request usage separates phases and records partial/error responses without double counting or content", () => {
  const root = mkdtempSync(path.join(tmpdir(), "request-usage-"));
  const store = new EventStore(root);
  try {
    const recorder = new RequestUsageRecorder(store, root, { callId: "call", taskId: "first", alias: "coder", role: "implementer", provider: "openai", modelId: "gpt-6.1-terra" });
    const message = { role: "assistant", responseId: "resp-1", content: "secret prompt must not appear", stopReason: "toolUse", usage: { input: 100, output: 20, cacheRead: 50, cacheWrite: 0, reasoning: 10, totalTokens: 170, cost: { total: 0.001 } } };
    recorder.event({ type: "message_end", message }, "primary");
    recorder.event({ type: "message_end", message }, "primary");
    recorder.event({ type: "message_end", message: { ...message } }, "primary");
    recorder.event({ type: "message_end", message: { ...message, responseId: "resp-2", stopReason: "error" } }, "recovery");
    recorder.event({ type: "message_end", message: { ...message, responseId: "resp-3" } }, "reflection");
    assert.equal(store.events.length, 3);
    assert.deepEqual(store.events.map(event => event.payload.phase), ["primary", "recovery", "reflection"]);
    const saved = readFileSync(path.join(root, "usage.jsonl"), "utf8");
    assert.doesNotMatch(saved, /secret prompt/);
    const first = store.events[0];
    assert.ok(first);
    assert.equal(first.payload.estimatedCostUsd, 0.001);
    assert.equal((first.payload.tokens as { output: number }).output, 20);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});
