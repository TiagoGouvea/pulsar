import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { configSchema } from "../src/config/schema.js";
import { correctionLimits } from "../src/repair.js";
import { updateActorLimit } from "../src/limit-command.js";
import { blockCommands, operatorTerminal } from "../src/operator-terminal.js";
import { failureSignature } from "../src/operator-pause.js";
import { EventStore, atomicJson } from "../src/state/store.js";
import { Budget } from "../src/state/budget.js";

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "unified-operator-"));
  atomicJson(path.join(root, "plan.json"), { schemaVersion: 1, tasks: [{ id: "storage", stageId: "4-test", title: "Storage", description: "Contract", criteria: ["Persists"] }] });
  atomicJson(path.join(root, "harness.config.json"), { schemaVersion: 1, project: { id: "test", workspace: "../app" }, models: { a: { adapter: "pi", modelId: "glm-test", family: "zhipu", reservationMicros: "700000" } }, roles: {}, budget: { limitMicros: "5000000" } });
  const directory = path.join(root, ".harness/runs/4-test"); mkdirSync(directory, { recursive: true });
  return { root, directory };
}

await test("actor corrections compose role, model and scope overrides; changing one does not increase total", () => {
  const f = fixture();
  try {
    const store = new EventStore(f.directory); new Budget(store, 5_000_000n).reserve("spent", "1000000"); store.close();
    updateActorLimit(f.root, "a", "repair", "cost", "0.45");
    updateActorLimit(f.root, "a", "human-revision", "time", "15");
    const config = configSchema.parse(JSON.parse(readFileSync(path.join(f.root, "harness.config.json"), "utf8")));
    assert.equal(correctionLimits(config, "a").reservationMicros, "450000");
    assert.equal(correctionLimits(config, "a", "human-revision").reservationMicros, "250000");
    assert.equal(correctionLimits(config, "a", "human-revision").timeoutMinutes, 15);
    assert.equal(config.budget.limitMicros, "5000000");
    assert.equal(config.models.a?.reservationMicros, "700000");
    const after = new EventStore(f.directory);
    try { assert.equal(new Budget(after, 5_000_000n).summary().reservedMicros, "1000000"); } finally { after.close(); }
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

await test("noninteractive pause prints precise continuation and never prompts or raises funds", async () => {
  const f = fixture(); const output: string[] = [];
  try {
    const next = await operatorTerminal(f.root, { kind: "stage-budget", taskId: "storage", additionalMicros: "350000", message: "Saldo insuficiente" }, { command: "resume", taskId: "storage" }, { interactive: false, ask: () => Promise.reject(new Error("must not prompt")), output: text => output.push(text) });
    assert.equal(next, null);
    assert.match(output.join("\n"), /budget add 0.35/);
    assert.match(output.join("\n"), /resume storage --check/);
    assert.equal(configSchema.parse(JSON.parse(readFileSync(path.join(f.root, "harness.config.json"), "utf8"))).budget.limitMicros, "5000000");
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

await test("selecting the displayed stage increase authorizes it once and records the operator decision", async () => {
  const f = fixture(); const prompts: string[] = []; const output: string[] = [];
  try {
    const next = await operatorTerminal(f.root, { kind: "stage-budget", taskId: "storage", additionalMicros: "350000", message: "Saldo insuficiente" }, { command: "resume", taskId: "storage" }, { interactive: true, ask: prompt => { prompts.push(prompt); return Promise.resolve(prompts.length === 1 ? "4" : "0"); }, output: text => output.push(text) });
    assert.equal(next?.command, "resume");
    assert.deepEqual(prompts, ["👤 Escolha: "]);
    const menu = output.find(text => text.includes("[2]")) ?? "";
    assert.match(menu, /Você decide se autoriza/);
    assert.match(menu, /\n\n👤 \[2\]/);
    assert.ok(menu.endsWith("[0] Deixar salvo e sair"));
    assert.doesNotMatch(menu, /\[1\]|diff|diferenças/i);
    assert.equal(configSchema.parse(JSON.parse(readFileSync(path.join(f.root, "harness.config.json"), "utf8"))).budget.limitMicros, "5350000");
    const store = new EventStore(f.directory);
    try { assert.equal(store.events.filter(event => event.type === "operator.decision").length, 1); } finally { store.close(); }
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

await test("selecting an individual cost or time change needs no second confirmation and preserves the stage cap", async () => {
  for (const reason of ["cost", "time"] as const) {
    const f = fixture(); const prompts: string[] = [];
    try {
      const next = await operatorTerminal(f.root, { kind: "individual-limit", taskId: "storage", alias: "a", scope: "repair", reason, reservationMicros: "250000", estimatedCostUsd: 0.2508, timeoutMinutes: 10, message: "Limite individual" }, { command: "resume", taskId: "storage" }, { interactive: true, ask: prompt => { prompts.push(prompt); return Promise.resolve(prompts.length === 1 ? "4" : "0"); }, output: () => {} });
      assert.equal(next?.command, "resume");
      assert.deepEqual(prompts, ["👤 Escolha: "]);
      const config = configSchema.parse(JSON.parse(readFileSync(path.join(f.root, "harness.config.json"), "utf8")));
      const limits = correctionLimits(config, "a");
      assert.equal(config.budget.limitMicros, "5000000");
      assert.equal(limits.reservationMicros, reason === "cost" ? "400000" : "250000");
      assert.equal(limits.timeoutMinutes, reason === "time" ? 15 : 10);
      const store = new EventStore(f.directory);
      try {
        assert.equal(store.events.filter(event => event.type === "operator.decision").length, 1);
        assert.equal(store.events.filter(event => event.type === "call.started" || event.type === "budget.reserved").length, 0);
      } finally { store.close(); }
    } finally { rmSync(f.root, { recursive: true, force: true }); }
  }
});

await test("local-only operator choice returns no paid execution permission", async () => {
  const f = fixture();
  try {
    const next = await operatorTerminal(f.root, { kind: "no-progress", taskId: "storage", message: "Sem progresso" }, { command: "resume", taskId: "storage" }, { interactive: true, ask: () => Promise.resolve("2"), output: () => {} });
    assert.equal(next?.gatesOnly, true);
  } finally { rmSync(f.root, { recursive: true, force: true }); }
});

await test("individual failure prints an actor change command and never a stage increase", () => {
  const commands = blockCommands({ kind: "individual-limit", taskId: "storage", alias: "a", scope: "repair", reason: "cost", reservationMicros: "250000", estimatedCostUsd: 0.2508, message: "Limite individual" }, { command: "resume", taskId: "storage" });
  assert.match((commands[0] ?? ""), /limits set a repair cost 0.40/);
  assert.doesNotMatch(commands.join("\n"), /budget add/);
});

await test("failure signatures ignore RPC and timestamps without conflating distinct failed tests", () => {
  const gate = (text: string) => [{ command: "test", code: 1, timedOut: false, stdout: text, stderr: "" }];
  assert.equal(failureSignature(gate('FAIL contract\n2026-11-28T12:00:01Z Error: RPC 0xabc denied')), failureSignature(gate('FAIL contract\n2026-11-28T14:02:08Z Error: RPC 0xdef denied')));
  assert.notEqual(failureSignature(gate('FAIL contract')), failureSignature(gate('FAIL isolation')));
});
