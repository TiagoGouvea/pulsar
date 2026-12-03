import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { candidateJudgments } from "../src/candidate-judgments.js";
import { atomicJson, EventStore } from "../src/state/store.js";

await test("changing only B preserves every A finding while refreshing the relative preference", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "candidate-judge-")); const store = new EventStore(directory);
  try {
    const options = { store, taskDir: path.join(directory, "tasks/feature"), taskId: "feature", task: { criteria: ["Validated"] }, alias: "j1", judgeId: "judge-1", revisionSet: "pair-1", identity: { modelId: "model", adapter: "pi", provider: "provider", thinkingLevel: "off" }, evidence: [{ id: "A", packet: { revision: "A1" } }, { id: "B", packet: { revision: "B1" } }], facts: [{ id: "A", revision: "A1" }, { id: "B", revision: "B1" }] };
    const a = { id: "A", eligible: true, findings: [{ criterion: "Security", severity: "major" as const, evidence: "rules:10", description: "Missing isolation" }] };
    const b = { id: "B", eligible: true, findings: [] };
    const initial = candidateJudgments(options);
    initial.merge({ judge: "j1", candidates: [a, b], preference: "A", reason: "Original preference" }, "call1");
    const next = candidateJudgments({ ...options, revisionSet: "pair-2", evidence: [options.evidence[0] ?? { id: "A", packet: {} }, { id: "B", packet: { revision: "B2" } }], facts: [{ id: "A", revision: "A1" }, { id: "B", revision: "B2" }] });
    assert.deepEqual(next.missingIds, ["B"]);
    assert.deepEqual(next.frozen, [a]);
    const merged = next.merge({ judge: "j1", candidates: [b], preference: "B", reason: "Updated comparison" }, "call2");
    assert.deepEqual(merged.candidates.find(entry => entry.id === "A"), a);
    assert.equal(merged.preference, "B");
    assert.throws(() => next.merge({ judge: "j1", candidates: [{ ...a, findings: [] }, b], preference: "B", reason: "Erased old issue" }, "invalid"), /congelado/);
    for (const changed of [{ task: { criteria: ["New criterion"] } }, { identity: { ...options.identity, modelId: "other" } }, { identity: { ...options.identity, thinkingLevel: "high" } }]) assert.deepEqual(candidateJudgments({ ...options, ...changed, revisionSet: "new-policy" }).missingIds, ["A", "B"]);
    assert.equal(store.events.filter(event => event.type === "call.started" || event.type === "budget.reserved").length, 0);
  } finally { store.close(); rmSync(directory, { recursive: true, force: true }); }
});

await test("legacy import requires the exact evidence, task, model and reasoning policy and preserves original artifacts", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "legacy-candidate-judge-")); const store = new EventStore(directory);
  try {
    const taskDir = path.join(directory, "tasks/feature");
    const task = { criteria: ["Validated"] };
    const entry = { id: "A", packet: { revision: "A1" } };
    const assessment = { judge: "judge-1", candidates: [{ id: "A", eligible: true, findings: [{ criterion: "Rules", severity: "major" as const, evidence: "rules.ts", description: "Incomplete validation" }] }], preference: null, reason: "Needs correction" };
    store.append("call.started", { callId: "legacy", role: "judge", alias: "j1", taskId: "feature", modelId: "model", adapter: "pi" });
    store.append("worker.provider_policy", { callId: "legacy", thinkingLevel: "off" });
    atomicJson(path.join(directory, "calls/legacy/request.json"), { prompt: JSON.stringify(task) + JSON.stringify(entry) });
    atomicJson(path.join(taskDir, "reviews/old/A-evidence.json"), entry.packet);
    const verdictFile = path.join(taskDir, "reviews/old/judge-1.json"); atomicJson(verdictFile, assessment);
    atomicJson(path.join(taskDir, "reviews/old/judge-1-response.json"), { callId: "legacy" });
    const original = readFileSync(verdictFile, "utf8");
    const options = { store, taskDir, taskId: "feature", task, alias: "j1", judgeId: "judge-1", revisionSet: "new", identity: { modelId: "model", adapter: "pi", provider: "openrouter", thinkingLevel: "off" }, evidence: [entry], facts: [{ id: "A", revision: "A1" }] };
    assert.deepEqual(candidateJudgments({ ...options, identity: { ...options.identity, thinkingLevel: "high" } }).missingIds, ["A"]);
    const reused = candidateJudgments(options);
    assert.deepEqual(reused.missingIds, []);
    assert.deepEqual(reused.frozen, assessment.candidates);
    assert.equal(readFileSync(verdictFile, "utf8"), original);
  } finally { store.close(); rmSync(directory, { recursive: true, force: true }); }
});
