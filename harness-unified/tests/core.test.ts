import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, appendFileSync, symlinkSync, rmSync, writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EventStore } from "../src/state/store.js";
import { Budget } from "../src/state/budget.js";
import { consolidate } from "../src/comparison.js";
import { importMirror } from "../src/state/import.js";
import { planSchema } from "../src/config/schema.js";
import { simulate } from "../src/simulation.js";
import { taskContext, parseObject } from "../src/runner.js";
import { applicationEnvironment, processCommand } from "../src/process.js";
import { createHash } from "node:crypto";

await test("replay preserves reservations and reconciles exactly once", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-budget-"));
  try {
    let store = new EventStore(root);
    let budget = new Budget(store, 1000n);
    budget.reserve("one", "600");
    budget.uncertain("one");
    assert.throws(() => budget.reserve("two", "500"), /insuficiente/);
    assert.throws(() => new EventStore(root), /gravador/);
    store.close();
    store = new EventStore(root);
    budget = new Budget(store, 1000n);
    assert.equal(budget.summary().uncertainMicros, "600");
    budget.settle("one", "450", "invoice-123");
    budget.settle("one", "450", "invoice-123");
    assert.deepEqual(budget.summary(), { confirmedMicros: "450", reservedMicros: "0", uncertainMicros: "0", availableMicros: "550" });
    assert.throws(() => budget.settle("one", "400", "different invoice"), /reutilizado/);
    store.close();
  } finally { rmSync(root, { recursive: true, force: true }); }
});

await test("recovers incomplete tail and refuses corruption inside history", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-tail-"));
  try {
    let store = new EventStore(root);
    store.append("started", {}, "start");
    store.close();
    const file = path.join(root, "events.jsonl");
    appendFileSync(file, '{"incomplete":');
    store = new EventStore(root);
    assert.equal(store.events.length, 2);
    assert.equal(store.events[1]?.type, "history.tail_recovered");
    store.close();
    appendFileSync(file, "invalid\n");
    assert.throws(() => new EventStore(root));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

await test("imports historical mirror idempotently and retains original evidence", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-import-"));
  const store = new EventStore(path.join(root, "run"));
  try {
    const source = path.join(root, "mirror.json");
    writeFileSync(source, JSON.stringify({ runId: "old", exportedAt: "2026-11-18", run: {}, tasks: [], milestones: [], approvals: [{ revision: "approved" }], providerCalls: [], ledgerEntries: [], costReservations: [{ state: "uncertain" }] }));
    assert.equal(importMirror(store, source).approvals, 1);
    importMirror(store, source);
    assert.equal(store.events.length, 1);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});

await test("judges retain disagreement and ineligible preferences cannot win", () => {
  const candidates = [{ id: "a", eligible: true, findings: [] }, { id: "b", eligible: true, findings: [] }];
  const a = { judge: "first", candidates, preference: "a", reason: "Criteria covered" };
  const b = { judge: "second", candidates, preference: "b", reason: "Simpler implementation" };
  assert.equal(consolidate(["a", "b"], [a, b]).status, "awaiting_human");
  assert.equal(consolidate(["a", "b"], [a, { ...b, preference: "a" }]).preference, "a");
  assert.throws(() => consolidate(["a", "b"], [a, a]), /distintos/);
  const rejected = candidates.map(c => ({ ...c, eligible: false }));
  assert.equal(consolidate(["a", "b"], [{ ...a, candidates: rejected }, { ...b, candidates: rejected }]).status, "no_eligible_candidate");
});

await test("plans reject missing dependencies and cycles", () => {
  const task = { id: "a", stageId: "3", title: "A", description: "Implement A", criteria: ["Works"], dependencies: ["missing"] };
  assert.equal(planSchema.safeParse({ schemaVersion: 1, tasks: [task] }).success, false);
  assert.equal(planSchema.safeParse({ schemaVersion: 1, tasks: [{ ...task, dependencies: ["a"] }] }).success, false);
});

await test("simulation resumes without duplicate calls and preserves human comparisons", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-simulation-"));
  const store = new EventStore(root);
  try {
    const config = {
      schemaVersion: 1, project: { id: "test", workspace: "." },
      models: Object.fromEntries(["a", "b", "j1", "j2"].map(alias => [alias, { adapter: "fake", modelId: alias, family: alias }])),
      roles: { implementer: { mode: "compare", models: ["a", "b"], judges: ["j1", "j2"], humanEvaluation: true } },
      budget: { limitMicros: "0" },
    };
    const plan = { schemaVersion: 1, tasks: [{ id: "task", stageId: "stage", title: "T", description: "Task", criteria: ["Works"] }] };
    assert.equal(simulate(store, config, plan).phase, "simulation_awaiting_human");
    const count = store.events.length;
    simulate(store, config, plan);
    assert.equal(store.events.length, count);
    assert.equal(store.events.filter(e => e.type === "comparison.prepared").length, 1);
    assert.throws(() => simulate(store, config, { ...plan, tasks: [] }), /mudou/);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});

await test("productive context includes original source and refuses source drift", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-context-"));
  try {
    const content = "Spearman exige 16 dias pareados e rho >= 0,55.";
    writeFileSync(path.join(root, "source.md"), content);
    const task = { id: "statistics", stageId: "3-insights", title: "Motor", description: "Implementar", criteria: ["Validar limiares"], sources: [{ path: "source.md", sha256: createHash("sha256").update(content).digest("hex") }] };
    assert.ok(taskContext(root, task).includes(content));
    writeFileSync(path.join(root, "source.md"), "Fonte alterada");
    assert.throws(() => taskContext(root, task), /Fonte alterada/);
    assert.deepEqual(parseObject('```json\n{"preference":"A"}\n```'), { preference: "A" });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

await test("process runner preserves leading status spaces and sends stdin", async () => {
  const result = await processCommand([process.execPath, "-e", "process.stdin.on('data', chunk => process.stdout.write(' M ' + chunk))"], tmpdir(), "file.ts");
  assert.equal(result.code, 0);
  assert.equal(result.stdout, " M file.ts");
});

await test("application Node is selected through nvm and inherited by child scripts", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-node-"));
  const originalPath = process.env.PATH;
  try {
    const nvm = path.join(root, "nvm");
    mkdirSync(nvm);
    writeFileSync(path.join(nvm, "nvm.sh"), 'nvm() { [ "$1" = "which" ] && [ "$2" = "22" ] && printf "%s\\n" "$HARNESS_TEST_NODE"; }\n');
    writeFileSync(path.join(root, ".nvmrc"), "22\n");
    const env = await applicationEnvironment(root, "24", { ...process.env, NVM_DIR: nvm, HARNESS_TEST_NODE: process.execPath });
    assert.ok(env.PATH.startsWith(path.dirname(process.execPath) + path.delimiter));
    assert.equal(process.env.PATH, originalPath);
    const child = await processCommand(["node", "-p", "process.execPath"], root, "", 10_000, env);
    assert.equal(child.code, 0);
    assert.equal(child.stdout.trim(), process.execPath);
    await assert.rejects(applicationEnvironment(root, "22", { ...process.env, NVM_DIR: path.join(root, "absent") }), /nvm install/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

await test("application Yarn bypasses lifecycle wrappers pinned to parent Node", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-yarn-wrapper-"));
  try {
    const nvm = path.join(root, "nvm");
    const wrapper = path.join(root, "yarn--parent");
    const realBin = path.join(root, "bin");
    for (const dir of [nvm, wrapper, realBin]) mkdirSync(dir);
    writeFileSync(path.join(nvm, "nvm.sh"), 'nvm() { printf "%s\\n" "$HARNESS_TEST_NODE"; }\n');
    writeFileSync(path.join(wrapper, "yarn"), '#!/bin/sh\nprintf "WRONG_NODE\\n"\n');
    writeFileSync(path.join(realBin, "yarn"), '#!/usr/bin/env node\nconsole.log(process.execPath);\n');
    for (const dir of [wrapper, realBin]) chmodSync(path.join(dir, "yarn"), 0o755);
    const selectedNode = path.join(nvm, "node");
    symlinkSync(process.execPath, selectedNode);
    const inherited = { ...process.env, NVM_DIR: nvm, HARNESS_TEST_NODE: selectedNode, NODE: "/wrong/node", npm_node_execpath: "/wrong/node", PATH: [wrapper, realBin, process.env.PATH ?? ""].join(path.delimiter) };
    const before = await processCommand(["yarn"], root, "", 10_000, inherited);
    assert.equal(before.stdout.trim(), "WRONG_NODE");
    const env = await applicationEnvironment(root, "22", inherited);
    const after = await processCommand(["yarn"], root, "", 10_000, env);
    assert.equal(after.code, 0);
    assert.equal(after.stdout.trim(), process.execPath);
    assert.equal(env.NODE, selectedNode);
    assert.equal(env.npm_node_execpath, selectedNode);
    assert.ok(!env.PATH.split(path.delimiter).includes(wrapper));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
