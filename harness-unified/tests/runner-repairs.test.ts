import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:net";
import { approveTestAmendments } from "../src/test-amendments.js";
import { runTask, acceptTask } from "../src/runner.js";
import { rebaseCandidate } from "../src/rebase.js";
import { snapshotTestEvidence } from "../src/test-protection.js";
import { Budget } from "../src/state/budget.js";
import { atomicJson, EventStore } from "../src/state/store.js";
import { checked } from "../src/process.js";
import { configSchema, planSchema } from "../src/config/schema.js";

type Mode = "legacy" | "judge-rejects" | "gate-rejects" | "weakens-tests" | "repair-interrupted" | "initial-interrupted";
function captureLogs(context: TestContext) {
  const lines: string[] = [];
  context.mock.method(console, "log", (text?: unknown) => { if (typeof text === "string") lines.push(text); });
  return lines;
}
async function fixture(mode: Mode, stageId = "3-insights", taskId = "feature", gatePort?: number) {
  const repo = realpathSync(mkdtempSync(path.join(tmpdir(), "unified-runner-")));
  const root = path.join(repo, "harness");
  mkdirSync(root);
  mkdirSync(path.join(repo, "app"));
  writeFileSync(path.join(repo, ".gitignore"), ".harness\n");
  writeFileSync(path.join(repo, "app", "model.ts"), "export const value = 0;\n");
  writeFileSync(path.join(repo, "app", "model.spec.ts"), "it('works',()=>{expect(value).toBe(1);});\n");
  if (gatePort !== undefined) atomicJson(path.join(repo, "app", "firebase.test.json"), { emulators: { firestore: { port: gatePort } } });
  const models = Object.fromEntries(["a", "b", "j1", "j2"].map(alias => [alias, { adapter: "codex", modelId: alias, family: alias, reservationMicros: alias === "b" ? "2000000" : alias.startsWith("j") ? "400000" : "1500000" }]));
  atomicJson(path.join(root, "harness.config.json"), { schemaVersion: 1, project: { id: "fixture", workspace: "../app" }, models, roles: { implementer: { mode: "compare", models: ["a", "b"], judges: ["j1", "j2"] } }, budget: { limitMicros: "13000000" } });
  atomicJson(path.join(root, "plan.json"), { schemaVersion: 1, tasks: [{ id: taskId, stageId, title: "Feature", description: "Implement", criteria: ["Works"] }] });
  await checked(["git", "init", "--quiet"], repo);
  await checked(["git", "add", "."], repo);
  await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "--quiet", "-m", "baseline"], repo);
  const calls: string[] = [];
  const hooks: Parameters<typeof runTask>[2] = {
    environment: () => Promise.resolve(process.env),
    install: () => Promise.resolve(),
    gate: (command, cwd) => Promise.resolve({ code: command[1] === "lint" && ["gate-rejects", "weakens-tests", "repair-interrupted"].includes(mode) && cwd.includes(`${taskId}-A`) ? 1 : 0, stdout: "gate output", stderr: "", timedOut: false }),
    worker: options => {
      calls.push(options.alias);
      if (["implementer", "human-revision"].includes(options.role)) {
        if (mode === "weakens-tests" && options.alias === "a" && options.limits) writeFileSync(path.join(options.cwd, "model.spec.ts"), "it('works',()=>{expect(value).toBeGreaterThan(0);});\n");
        writeFileSync(path.join(options.cwd, "model.ts"), `export const value = ${calls.length};\n`);
        if (mode === "initial-interrupted" && options.alias === "a" && !options.limits) return Promise.reject(new Error("Limite de tempo atingido"));
        if (mode === "repair-interrupted" && options.alias === "a" && calls.filter(alias => alias === "a").length === 3) return Promise.reject(new Error("Limite de custo atingido"));
        return Promise.resolve({ callId: "mock", text: '{"summary":"done"}' });
      }
      return Promise.resolve({ callId: "mock", text: JSON.stringify({ judge: options.alias, candidates: ["A", "B"].filter(id => (JSON.parse(readFileSync(path.join(root, `.harness/runs/${stageId}/tasks/${taskId}`, id, "candidate.json"), "utf8")) as { gatesPassed: boolean }).gatesPassed).map(id => ({ id, eligible: id !== "A" || mode !== "judge-rejects", findings: id === "A" && mode === "judge-rejects" ? [{ criterion: "Works", severity: "major", evidence: "model.ts", description: "Missing behavior" }] : [] })), preference: "B", reason: "Verified fixture" }) });
    },
  };
  const events = () => readFileSync(path.join(root, `.harness/runs/${stageId}/events.jsonl`), "utf8").trim().split("\n").map(line => JSON.parse(line) as { type: string; payload: { candidateId?: string; sourceCallId?: string | null } });
  return { repo, root, calls, hooks, events };
}

await test("stage 4 runs and accepts without reading or changing stage 3; pilot allowlist blocks another task", async context => {
  captureLogs(context);
  const f = await fixture("legacy", "4-curadoria");
  try {
    const historical = path.join(f.root, ".harness/runs/3-insights");
    const store = new EventStore(historical);
    new Budget(store, 24_200_000n).reserve("old", "24200000");
    store.close();
    const before = readFileSync(path.join(historical, "events.jsonl"), "utf8");
    const configFile = path.join(f.root, "harness.config.json");
    const config = configSchema.parse(JSON.parse(readFileSync(configFile, "utf8")));
    config.execution = { allowedTaskIds: ["feature"], label: "One task pilot" };
    atomicJson(configFile, config);
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.length, 4);
    await acceptTask(f.root, "feature", "B");
    assert.ok(f.events().some(event => event.type === "task.accepted"));
    const file = path.join(f.root, "plan.json");
    const plan = planSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    const firstTask = plan.tasks[0];
    assert.ok(firstTask);
    plan.tasks.push({ ...firstTask, id: "outside-pilot" });
    atomicJson(file, plan);
    await assert.rejects(runTask(f.root, "outside-pilot", f.hooks), /fora do piloto/);
    assert.equal(f.calls.length, 4);
    assert.equal(readFileSync(path.join(historical, "events.jsonl"), "utf8"), before);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("legacy rejected candidate is corrected on resume rather than silently reused", async context => {
  const lines = captureLogs(context);
  const f = await fixture("legacy");
  try {
    const tree = path.join(f.root, ".harness/worktrees/feature-A");
    await checked(["git", "worktree", "add", "--detach", tree, "HEAD"], f.repo);
    const revision = await checked(["git", "rev-parse", "HEAD"], tree);
    const dir = path.join(f.root, ".harness/runs/3-insights/tasks/feature/A");
    atomicJson(path.join(dir, "candidate.json"), { id: "A", cwd: path.join(tree, "app"), revision, diff: "", gatesPassed: false });
    atomicJson(path.join(dir, "gates.json"), [{ command: "lint", code: 1, stdout: "unused helper", stderr: "", timedOut: false }]);
    atomicJson(path.join(dir, "gate-diagnosis.json"), { revision, cause: "HTTP 403 in the fixture; preserve assertions" });
    const originalWorker = f.hooks.worker; assert.ok(originalWorker);
    await runTask(f.root, "feature", { ...f.hooks, worker: options => {
      if (options.alias === "a") assert.match(options.prompt, /localDiagnosis.*HTTP 403/);
      return originalWorker(options);
    } });
    assert.equal(f.calls.filter(alias => alias === "a").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started" && event.payload.candidateId === "A").length, 1);
    const candidate = JSON.parse(readFileSync(path.join(dir, "candidate.json"), "utf8")) as { gatesPassed: boolean };
    assert.equal(candidate.gatesPassed, true);
    assert.ok(lines.some(line => line.includes("CORREÇÃO 1/2")));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("raising a judge cap on resume archives its prior protocol and reuses both completed verdicts", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const file = path.join(f.root, "harness.config.json");
    const config = configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    const judge = config.models.j2;
    assert.ok(judge);
    judge.reservationMicros = "500000";
    atomicJson(file, config);
    const count = f.calls.length;
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.length, count);
    assert.equal(f.events().filter(event => event.type === "protocol.judge_budget_changed").length, 1);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("an old comparison cannot authorize A after B changed and its new judgments are pending", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const file = path.join(f.root, ".harness/runs/3-insights/tasks/feature/B/candidate.json");
    const candidate = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    atomicJson(file, { ...candidate, revision: "0".repeat(40), gatesPassed: false });
    await assert.rejects(acceptTask(f.root, "feature", "A"), /Comparação desatualizada/);
    assert.equal(f.events().filter(event => event.type === "task.accepted").length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("judge rejection allows only two repairs, refreshes both verdicts and never resets on resume", async context => {
  const lines = captureLogs(context);
  const f = await fixture("judge-rejects");
  try {
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.filter(alias => alias === "a").length, 3);
    assert.equal(f.calls.filter(alias => alias === "j1").length, 3);
    assert.equal(f.calls.filter(alias => alias === "j2").length, 3);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started" && event.payload.candidateId === "A").length, 2);
    const count = f.calls.length;
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.length, count);
    assert.ok(lines.some(line => line.includes("correções esgotado")));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("a judge-ineligible candidate needs the explicit human override and the override is recorded", async context => {
  captureLogs(context);
  const f = await fixture("judge-rejects");
  try {
    await runTask(f.root, "feature", f.hooks);
    await assert.rejects(acceptTask(f.root, "feature", "A"), /sem elegibilidade/);
    await acceptTask(f.root, "feature", "A", true);
    const accepted = f.events().filter(event => event.type === "task.accepted");
    assert.equal(accepted.length, 1);
    assert.equal((accepted[0]?.payload as Record<string, unknown>).judgeEligibilityOverridden, true);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("persistent gate failure stops after two repairs and keeps that candidate ineligible", async context => {
  const lines = captureLogs(context);
  const f = await fixture("gate-rejects");
  try {
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.filter(alias => alias === "a").length, 3);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started" && event.payload.candidateId === "A").length, 2);
    const result = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/comparison.json"), "utf8")) as { result: { eligible: string[] } };
    assert.deepEqual(result.result.eligible, ["B"]);
    assert.ok(lines.some(line => line.includes("REPROVADO")));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("funded automatic corrections protect judge money and a turn limit does not cause an extra operator pause or third repair", async context => {
  captureLogs(context);
  const { ExecutionLimitError } = await import("../src/turn-limit.js");
  const f = await fixture("gate-rejects");
  try {
    const invoke = f.hooks.worker; assert.ok(invoke);
    await runTask(f.root, "feature", { ...f.hooks, worker: async options => {
      const result = await invoke(options);
      if (options.alias === "a" && options.limits) {
        assert.ok(BigInt(options.auxiliaryReserveFloorMicros ?? "0") >= 800000n);
        throw new ExecutionLimitError("Partial turn reached its cap", { alias: "a", role: "implementer", reason: "cost", reservationMicros: options.limits.reservationMicros, timeoutMinutes: options.limits.timeoutMinutes, estimatedCostUsd: 0.251, correction: true });
      }
      return result;
    } });
    assert.equal(f.calls.filter(alias => alias === "a").length, 3);
    assert.equal(f.events().filter(event => event.type === "candidate.limit_continued").length, 2);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started").length, 2);
    assert.ok(f.calls.includes("j1") && f.calls.includes("j2"));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("a capped initial turn with valid partial code continues to judges without restarting the implementer", async context => {
  captureLogs(context);
  const { ExecutionLimitError } = await import("../src/turn-limit.js");
  const f = await fixture("legacy");
  try {
    const invoke = f.hooks.worker; assert.ok(invoke);
    await runTask(f.root, "feature", { ...f.hooks, worker: async options => {
      const result = await invoke(options);
      if (options.alias === "a" && options.role === "implementer") throw new ExecutionLimitError("Initial turn timed out", { alias: "a", role: "implementer", reason: "time", reservationMicros: "1500000", timeoutMinutes: 20, estimatedCostUsd: 0.1, correction: false });
      return result;
    } });
    assert.deepEqual(f.calls, ["a", "b", "j1", "j2"]);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started").length, 0);
    assert.equal(f.events().filter(event => event.type === "candidate.limit_continued").length, 1);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("test protection keeps its original baseline across both repair rounds", async context => {
  captureLogs(context);
  const f = await fixture("weakens-tests");
  try {
    await assert.rejects(runTask(f.root, "feature", f.hooks), /Alterações intencionais/);
    const gates = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/A/gates.json"), "utf8")) as { command: string; code: number }[];
    assert.equal(gates[0]?.command, "test-protection");
    assert.equal(gates[0].code, 1);
    assert.equal(f.calls.filter(alias => alias === "a").length, 2);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("an interrupted last repair validates partial files and continues to B without a third repair", async context => {
  const lines = captureLogs(context);
  const f = await fixture("repair-interrupted");
  try {
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.filter(alias => alias === "a").length, 3);
    assert.equal(f.calls.filter(alias => alias === "b").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_interrupted").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_salvaged").length, 1);
    assert.ok(lines.some(line => line.includes("Revalidando alterações parciais")));
    const count = f.calls.length;
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.length, count);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


async function seedPartial(f: Awaited<ReturnType<typeof fixture>>, kind: "untracked" | "committed" | "empty" | "outside") {
  for (const id of ["A", "B"]) {
    const tree = path.join(f.root, `.harness/worktrees/feature-${id}`);
    await checked(["git", "worktree", "add", "--detach", tree, "HEAD"], f.repo);
    if (id === "A") atomicJson(path.join(f.root, ".harness/runs/3-insights/tasks/feature/A/candidate.json"), { id, cwd: path.join(tree, "app"), revision: await checked(["git", "rev-parse", "HEAD"], tree), diff: "", gatesPassed: true });
    else {
      if (kind !== "empty") writeFileSync(path.join(tree, "app", "partial.ts"), "export const preserved = true;\n");
      if (kind === "committed") {
        await checked(["git", "add", "app"], tree);
        await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "-m", "partial work"], tree);
      }
      if (kind === "outside") writeFileSync(path.join(tree, "outside.txt"), "unauthorized\n");
    }
  }
  const store = new EventStore(path.join(f.root, ".harness/runs/3-insights"));
  try {
    new Budget(store, 13_000_000n).reserve("prior-b", "11200000");
    store.append("call.started", { callId: "prior-b", taskId: "feature", alias: "b", role: "implementer", cwd: path.join(f.root, ".harness/worktrees/feature-B/app") });
    store.append("call.failed", { callId: "prior-b", error: "Initial timeout" });
  } finally { store.close(); }
}

await test("initial timeout validates partial files without invoking a second implementation", async context => {
  const lines = captureLogs(context);
  const f = await fixture("initial-interrupted");
  try {
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.filter(alias => alias === "a").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.implementation_interrupted").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.partial_validated" && event.payload.candidateId === "A").length, 1);
    assert.ok(lines.some(line => line.includes("validando código parcial preservado")));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("resume validates untracked or committed B partials even below a full implementation reservation", async context => {
  captureLogs(context);
  for (const kind of ["untracked", "committed"] as const) {
    const f = await fixture("legacy");
    try {
      await seedPartial(f, kind);
      await assert.rejects(runTask(f.root, "feature", f.hooks), /Bloco financeiro/);
      assert.deepEqual(f.calls, [], "partial code is validated before asking for the complete financial block");
      const configFile = path.join(f.root, "harness.config.json");
      const config = configSchema.parse(JSON.parse(readFileSync(configFile, "utf8")));
      config.budget.limitMicros = "16200000"; atomicJson(configFile, config);
      await runTask(f.root, "feature", f.hooks);
      assert.equal(f.calls.filter(alias => alias === "b").length, 0);
      assert.deepEqual(f.calls.sort(), ["j1", "j2"]);
      const validated = f.events().find(event => event.type === "candidate.partial_validated");
      assert.equal(validated?.payload.sourceCallId, "prior-b");
      const file = path.join(f.root, ".harness/runs/3-insights/tasks/feature/B/candidate.json");
      const candidate = JSON.parse(readFileSync(file, "utf8")) as { gatesPassed: boolean; diff: string };
      assert.equal(candidate.gatesPassed, true);
      assert.match(candidate.diff, /preserved = true/);
      const count = f.calls.length;
      await runTask(f.root, "feature", f.hooks);
      assert.equal(f.calls.length, count);
      assert.equal(f.events().filter(event => event.type === "candidate.partial_validation_started").length, 1);
    } finally { rmSync(f.repo, { recursive: true, force: true }); }
  }
});

await test("failed partial gates request only a bounded repair rather than another full implementation", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await seedPartial(f, "untracked");
    const invoke = f.hooks.worker;
    assert.ok(invoke);
    f.hooks.worker = options => {
      if (options.alias === "b") assert.equal(options.limits?.reservationMicros, "250000");
      return invoke(options);
    };
    let first = true;
    f.hooks.gate = (command, cwd) => {
      const failed = command[1] === "lint" && cwd.includes("feature-B") && first;
      if (failed) first = false;
      return Promise.resolve({ code: failed ? 1 : 0, stdout: "lint detail", stderr: "", timedOut: false });
    };
    await assert.rejects(runTask(f.root, "feature", f.hooks), /Bloco financeiro/);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started").length, 0);
    const configFile = path.join(f.root, "harness.config.json");
    const config = configSchema.parse(JSON.parse(readFileSync(configFile, "utf8")));
    config.budget.limitMicros = "16200000"; atomicJson(configFile, config);
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.filter(alias => alias === "b").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started" && event.payload.candidateId === "B").length, 1);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("unchanged workspace is not promoted as completed partial implementation", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await seedPartial(f, "empty");
    await assert.rejects(runTask(f.root, "feature", f.hooks), /Bloco financeiro/);
    assert.equal(f.events().filter(event => event.type === "candidate.partial_validated").length, 0);
    const configFile = path.join(f.root, "harness.config.json");
    const config = configSchema.parse(JSON.parse(readFileSync(configFile, "utf8")));
    config.budget.limitMicros = "18200000"; atomicJson(configFile, config);
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.filter(alias => alias === "b").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.partial_validated").length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("partial recovery fails closed for edits outside the application", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await seedPartial(f, "outside");
    await assert.rejects(runTask(f.root, "feature", f.hooks), /fora da aplicação/);
    assert.equal(f.calls.length, 0);
    assert.equal(f.events().filter(event => event.type === "candidate.partial_validated").length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("human revision uses only the chosen implementer once, rejudges both and preserves written feedback", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const form = path.join(f.root, "avaliacao-feature.md");
    writeFileSync(form, "# Human review\nPrefer B. Simplify the text; keep details optional.\n");
    const feedback = readFileSync(form, "utf8");
    const originalCalls = f.calls.length;
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "B" } });
    assert.deepEqual(f.calls.slice(originalCalls), ["b", "j1", "j2"]);
    assert.equal(readFileSync(form, "utf8"), feedback);
    assert.equal(f.events().filter(e => e.type === "candidate.repair_started").length, 0);
    const comparison = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/comparison.json"), "utf8")) as { humanRevision: string };
    assert.ok(comparison.humanRevision);
    const before = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/human-revisions", comparison.humanRevision, "comparison-before.json"), "utf8")) as { humanRevision?: string };
    assert.equal(before.humanRevision, undefined);
    const count = f.calls.length;
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "B" } });
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.length, count);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("human revision preflights the entire round and check does not run workers", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const file = path.join(f.root, "harness.config.json");
    const config = JSON.parse(readFileSync(file, "utf8")) as { budget: { limitMicros: string } };
    config.budget.limitMicros = "100000";
    atomicJson(file, config);
    const count = f.calls.length;
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "B", checkOnly: true } });
    await assert.rejects(runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "B" } }), /saldo insuficiente/);
    assert.equal(f.calls.length, count);
    assert.equal(f.events().filter(e => e.type === "human_revision.started").length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("interrupted human judgment resumes without another implementation or losing comments", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const original = f.hooks.worker;
    if (!original) throw new Error("Fixture worker missing");
    let stop = true;
    const hooks = { ...f.hooks, worker: (options: Parameters<typeof original>[0]) => {
      if (options.role === "judge" && options.alias === "j2" && stop) { stop = false; return Promise.reject(new Error("judge interrupted")); }
      return original(options);
    }, humanRevision: { candidateId: "B" } };
    await assert.rejects(runTask(f.root, "feature", hooks), /judge interrupted/);
    await assert.rejects(runTask(f.root, "feature", f.hooks), /Revisão humana pendente/);
    await assert.rejects(acceptTask(f.root, "feature", "B"), /aceite bloqueado/);
    const count = f.calls.filter(a => a === "b").length;
    await runTask(f.root, "feature", hooks);
    assert.equal(f.calls.filter(a => a === "b").length, count);
    assert.equal(f.events().filter(e => e.type === "human_revision.completed").length, 1);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("failed human gates block all paid judgments; exact operator approval permits local revalidation only", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const original = f.hooks.worker;
    if (!original) throw new Error("Missing fixture worker");
    const hooks = { ...f.hooks, humanRevision: { candidateId: "B" }, worker: (options: Parameters<typeof original>[0]) => {
      if (options.role === "human-revision") writeFileSync(path.join(options.cwd, "model.spec.ts"), "it('works',()=>{expect(value).toBe(2);});\n");
      return original(options);
    } };
    const count = f.calls.length;
    await assert.rejects(runTask(f.root, "feature", hooks), /Nenhum julgador foi chamado/);
    assert.deepEqual(f.calls.slice(count), ["b"]);
    await assert.rejects(runTask(f.root, "feature", hooks), /Nenhum julgador foi chamado/);
    assert.deepEqual(f.calls.slice(count), ["b"]);
    const revision = await checked(["git", "rev-parse", "HEAD"], path.join(f.root, ".harness/worktrees/feature-B"));
    await assert.rejects(approveTestAmendments(f.root, "feature", "B", "0".repeat(40)), /revisão atual exata/);
    await approveTestAmendments(f.root, "feature", "B", revision);
    await runTask(f.root, "feature", hooks);
    assert.deepEqual(f.calls.slice(count), ["b", "j1", "j2"]);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("initial round preflight blocks before worktrees, installs, gates or paid workers while check remains local", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    const file = path.join(f.root, "harness.config.json");
    const config = JSON.parse(readFileSync(file, "utf8")) as { budget: { limitMicros: string } };
    config.budget.limitMicros = "100000";
    atomicJson(file, config);
    const hooks = { ...f.hooks, environment: () => Promise.reject(new Error("must not prepare app")), install: () => Promise.reject(new Error("must not install")) };
    await runTask(f.root, "feature", { ...hooks, checkOnly: true });
    assert.equal(f.calls.length, 0);
    assert.equal(existsSync(path.join(f.root, ".harness/worktrees")), false);
    await assert.rejects(runTask(f.root, "feature", hooks), /Bloco financeiro/);
    assert.equal(f.calls.length, 0);
    assert.equal(f.events().filter(event => event.type === "budget.reserved").length, 0);
    assert.equal(existsSync(path.join(f.root, ".harness/worktrees")), false);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("all candidates failing gates cause no paid judgments", async context => {
  const lines = captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", { ...f.hooks, gate: () => Promise.resolve({ code: 1, stdout: "bad syntax", stderr: "", timedOut: false }) });
    assert.ok(!f.calls.includes("j1") && !f.calls.includes("j2"));
    const comparison = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/comparison.json"), "utf8")) as { result: { eligible: string[]; assessments: unknown[]; basis: string } };
    assert.deepEqual(comparison.result.eligible, []);
    assert.deepEqual(comparison.result.assessments, []);
    assert.equal(comparison.result.basis, "mandatory-gates");
    assert.ok(lines.some(line => line.includes("yarn harness revise feature A --check")));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("the last eligible candidate can fail during judge-driven repair without an empty paid judgment in the next cycle", async context => {
  captureLogs(context);
  const f = await fixture("judge-rejects");
  try {
    await runTask(f.root, "feature", { ...f.hooks, gate: (_, cwd) => Promise.resolve({ code: cwd.includes("feature-B") || f.calls.filter(alias => alias === "a").length > 1 ? 1 : 0, stdout: "gate", stderr: "", timedOut: false }) });
    assert.equal(f.calls.filter(alias => alias === "j1").length, 1);
    assert.equal(f.calls.filter(alias => alias === "j2").length, 1);
    assert.equal(f.events().filter(event => event.type === "task.judgments_skipped").length, 1);
    assert.equal(f.calls.filter(alias => alias === "a").length, 3);
    assert.equal(f.calls.filter(alias => alias === "b").length, 3);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("explicit revision can recover A after both candidates failed gates without requiring a fabricated prior judgment for B", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", { ...f.hooks, gate: () => Promise.resolve({ code: 1, stdout: "gate failed", stderr: "", timedOut: false }) });
    const before = f.calls.length;
    writeFileSync(path.join(f.root, "avaliacao-feature.md"), "# Review\nFix the rules in A. Keep B untouched.\n");
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" } });
    assert.deepEqual(f.calls.slice(before), ["a", "j1", "j2"]);
    const comparison = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/comparison.json"), "utf8")) as { result: { eligible: string[] } };
    assert.deepEqual(comparison.result.eligible, ["A"]);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("provider credit rejection preserves partial work and stops repairs and judgments", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    const invoke = f.hooks.worker;
    if (!invoke) throw new Error("fixture missing");
    await assert.rejects(runTask(f.root, "feature", { ...f.hooks, worker: async options => {
      await invoke(options);
      throw new Error("402: This request requires more credits");
    } }), /Provedor bloqueou/);
    assert.deepEqual(f.calls, ["a"]);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started").length, 0);
    assert.ok(existsSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/A/candidate.json")));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("gates-only revalidates saved candidates without workers, repairs or judgments", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const before = f.calls.length;
    let gates = 0;
    await runTask(f.root, "feature", { ...f.hooks, gatesOnly: true, worker: () => Promise.reject(new Error("must not invoke")), gate: () => { gates += 1; return Promise.resolve({ code: 0, stdout: "passed", stderr: "", timedOut: false }); } });
    assert.equal(gates, 10);
    assert.equal(f.calls.length, before);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("operator approval also covers a pending initial implementation without a human-revision event", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const tree = path.join(f.root, ".harness/worktrees/feature-B");
    const cwd = path.join(tree, "app");
    const dir = path.join(f.root, ".harness/runs/3-insights/tasks/feature/B");
    atomicJson(path.join(dir, "repair-test-baseline.json"), await snapshotTestEvidence(cwd));
    writeFileSync(path.join(cwd, "model.spec.ts"), "it('works',()=>{expect(value).toBe(2);});\n");
    await checked(["git", "add", "app"], tree);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "-m", "recover test"], tree);
    const revision = await checked(["git", "rev-parse", "HEAD"], tree);
    const file = path.join(dir, "candidate.json");
    const candidate = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    atomicJson(file, { ...candidate, revision, gatesPassed: false });
    const store = new EventStore(path.join(f.root, ".harness/runs/3-insights"));
    try { store.append("call.started", { taskId: "feature", alias: "b", role: "implementer", cwd }); } finally { store.close(); }
    await approveTestAmendments(f.root, "feature", "B", revision);
    const count = f.calls.length;
    await runTask(f.root, "feature", { ...f.hooks, gatesOnly: true });
    assert.equal(f.calls.length, count);
    assert.equal((JSON.parse(readFileSync(file, "utf8")) as { gatesPassed: boolean }).gatesPassed, true);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("a diagnostic-only repair with the same failing gate pauses before a second paid repair", async context => {
  captureLogs(context);
  const f = await fixture("gate-rejects");
  const original = f.hooks.worker;
    assert.ok(original);
  try {
    const hooks = { ...f.hooks, worker: async (options: Parameters<typeof original>[0]) => {
      if (options.alias === "a" && options.limits) {
        f.calls.push("a");
        writeFileSync(path.join(options.cwd, "probe.spec.ts"), "it('probe',()=>expect(true).toBe(true));\n");
        return { callId: "diagnostic", text: "diagnostic only" };
      }
      return original(options);
    } };
    await assert.rejects(runTask(f.root, "feature", hooks), /Correção sem progresso/);
    assert.equal(f.calls.filter(alias => alias === "a").length, 2);
    assert.equal(f.calls.includes("j1"), false);
    assert.ok(f.events().some(event => event.type === "candidate.no_progress"));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("contract gates run first and missing real integration tests fail before broad suites or judges", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    const file = path.join(f.root, "harness.config.json");
    const config = configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    config.contractGates = [{ id: "repository", tasks: ["feature"], requiredPaths: ["missing.integration.spec.ts"], command: ["yarn", "contract"] }];
    atomicJson(file, config);
    let broadGates = 0;
    await runTask(f.root, "feature", { ...f.hooks, gate: () => { broadGates++; return Promise.resolve({ code: 0, stdout: "ok", stderr: "", timedOut: false }); } });
    // The implementation fixture changes production on each repair, so its
    // missing contract can instead exhaust bounded rounds; verify no broad gate.
    assert.equal(broadGates, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("configured correction limits reach workers and explicit human revision without changing stage cap", async context => {
  captureLogs(context);
  const f = await fixture("gate-rejects");
  try {
    const file = path.join(f.root, "harness.config.json");
    const raw = configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    raw.corrections = { reservationMicros: "250000", timeoutMinutes: 10, roles: {}, overrides: {}, models: { a: { reservationMicros: "450000", timeoutMinutes: 15 } } };
    atomicJson(file, raw);
    const original = f.hooks.worker;
    assert.ok(original);
    let seen = 0;
    await runTask(f.root, "feature", { ...f.hooks, worker: options => {
      if (options.alias === "a" && options.limits) { assert.equal(options.limits.reservationMicros, "450000"); assert.equal(options.limits.timeoutMinutes, 15); seen++; }
      return original(options);
    } });
    assert.equal(seen, 2);
    assert.equal(configSchema.parse(JSON.parse(readFileSync(file, "utf8"))).budget.limitMicros, "13000000");
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("interactive test approval requires exact explicit confirmation without a diff step", async context => {
  captureLogs(context);
  const { operatorTerminal } = await import("../src/operator-terminal.js");
  const { OperatorPause } = await import("../src/operator-pause.js");
  const f = await fixture("weakens-tests");
  try {
    let pause: InstanceType<typeof OperatorPause> | undefined;
    try { await runTask(f.root, "feature", f.hooks); } catch (error) { if (error instanceof OperatorPause) pause = error; else throw error; }
    assert.ok(pause);
    const recorded = new EventStore(path.join(f.root, ".harness/runs/3-insights"));
    recorded.append("call.started", { taskId: "feature", alias: "a", role: "implementer", cwd: path.join(f.root, ".harness/worktrees/feature-A/app") });
    recorded.close();
    const output: string[] = []; const answers = ["3", "nao", "3", "sim"];
    const before = f.calls.length;
    const selection = await operatorTerminal(f.root, pause.block, { command: "resume", taskId: "feature" }, { interactive: true, output: text => output.push(text), ask: () => {
      const answer = answers.shift() ?? "0";
      if (answer === "nao") assert.equal(existsSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/A/test-amendment-approval.json")), false);
      return Promise.resolve(answer);
    } });
    assert.equal(selection?.command, "resume");
    assert.ok(output.every(line => !line.includes("[1]") && !line.includes("Escolha 1")));
    assert.ok(output.some(line => line.includes("resultados esperados") && line.includes("seu aceite final") && line.includes("\n\n👤 [2]")));
    const approval = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/A/test-amendment-approval.json"), "utf8")) as { revision: string };
    assert.equal(approval.revision, pause.block.revision);
    assert.equal(f.calls.length, before);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("explicit primary actor cap changes are audited and preserve completed work on resume", async context => {
  captureLogs(context);
  const { updateActorLimit } = await import("../src/limit-command.js");
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const before = f.calls.length;
    updateActorLimit(f.root, "a", "primary", "cost", "1.75");
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.length, before);
    assert.ok(f.events().some(event => event.type === "protocol.operator_model_limit_changed"));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("a newly required contract revalidates existing candidates before issuing fresh judgments", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const file = path.join(f.root, "harness.config.json");
    const config = configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    config.contractGates = [{ id: "repository", tasks: ["feature"], requiredPaths: ["model.spec.ts"], command: ["yarn", "contract"] }];
    atomicJson(file, config);
    const order: string[] = [];
    await runTask(f.root, "feature", { ...f.hooks, gate: command => { order.push(command[1] ?? ""); return Promise.resolve({ code: 0, stdout: "ok", stderr: "", timedOut: false }); } });
    assert.equal(order[0], "contract");
    assert.equal(order[6], "contract");
    assert.equal(f.calls.filter(alias => alias === "a").length, 1);
    assert.equal(f.calls.filter(alias => alias === "b").length, 1);
    assert.equal(f.calls.filter(alias => alias === "j1").length, 2);
    assert.ok(f.events().some(event => event.type === "protocol.operational_policy_changed"));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("a valid human revision partial continues to judgments without repeating or raising its individual limit", async context => {
  captureLogs(context);
  const { ExecutionLimitError } = await import("../src/turn-limit.js");
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const original = f.hooks.worker; assert.ok(original);
    const hooks = { ...f.hooks, humanRevision: { candidateId: "A" }, worker: async (options: Parameters<typeof original>[0]) => {
      const result = await original(options);
      if (options.role === "human-revision") throw new ExecutionLimitError("Limite individual atingido", { alias: "a", role: "human-revision", reason: "cost", reservationMicros: "250000", timeoutMinutes: 10, estimatedCostUsd: 0.26, correction: true });
      return result;
    } };
    await runTask(f.root, "feature", hooks);
    assert.ok(f.events().some(event => event.type === "human_revision.limit_salvaged"));
    const count = f.calls.filter(alias => alias === "a").length;
    await runTask(f.root, "feature", hooks);
    assert.equal(f.calls.filter(alias => alias === "a").length, count);
    assert.ok(f.events().some(event => event.type === "human_revision.completed"));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("accept refuses old verdicts after contract changes even if local gates have been rerun", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const file = path.join(f.root, "harness.config.json");
    const config = configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    config.contractGates = [{ id: "repo", tasks: ["feature"], requiredPaths: ["model.spec.ts"], command: ["yarn", "contract"] }];
    atomicJson(file, config);
    await assert.rejects(acceptTask(f.root, "feature", "B"), /Contratos obrigatórios mudaram/);
    await runTask(f.root, "feature", { ...f.hooks, gatesOnly: true });
    await assert.rejects(acceptTask(f.root, "feature", "B"), /Contratos obrigatórios mudaram/);
    await runTask(f.root, "feature", f.hooks);
    await acceptTask(f.root, "feature", "B");
    assert.ok(f.events().some(event => event.type === "task.accepted"));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("gates-only really revalidates a completed human revision without repeating models or changing its verdicts", async context => {
  const lines = captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" } });
    const comparisonFile = path.join(f.root, ".harness/runs/3-insights/tasks/feature/comparison.json");
    const before = readFileSync(comparisonFile, "utf8");
    const calls = f.calls.length;
    let gates = 0;
    const start = lines.length;
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" }, gatesOnly: true, gate: () => { gates++; return Promise.resolve({ code: 0, stdout: "passed", stderr: "", timedOut: false }); } });
    assert.equal(gates, 5);
    assert.equal(f.calls.length, calls);
    assert.equal(readFileSync(comparisonFile, "utf8"), before);
    assert.ok(lines.slice(start).some(line => line.includes("Verificações locais concluídas para A") && line.includes("\n\n👤") && line.includes("avaliação manual")));
    assert.ok(!lines.slice(start).some(line => line.includes("Este feedback já foi processado")));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("completed rejected review explains the next correction and local-only reruns preserve rejection", async context => {
  const lines = captureLogs(context);
  const { assessmentSchema } = await import("../src/comparison.js");
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", { ...f.hooks, gate: () => Promise.resolve({ code: 1, stdout: "failed", stderr: "", timedOut: false }) });
    const original = f.hooks.worker; assert.ok(original);
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" }, worker: async options => {
      const response = await original(options);
      if (options.role !== "judge") return response;
      const assessment = assessmentSchema.parse(JSON.parse(response.text));
      for (const candidate of assessment.candidates) {
        candidate.eligible = false;
        candidate.findings = [{ criterion: "Works", severity: "major", evidence: "model.ts", description: "Needs review correction" }];
      }
      return { ...response, text: JSON.stringify(assessment) };
    } });
    const calls = f.calls.length;
    const duplicateStart = lines.length;
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" } });
    const duplicate = lines.slice(duplicateStart).join("\n");
    assert.match(duplicate, /\n\n/);
    assert.match(duplicate, /Os julgamentos salvos reprovaram/);
    assert.doesNotMatch(duplicate, /Teste o resultado|Todas as chamadas entram/);
    assert.match(duplicate, /\n\n🤖 Próximo passo do agente orquestrador:/);
    assert.match(duplicate, /Nenhuma ação humana é necessária agora/);
    assert.doesNotMatch(duplicate, /atualize o direcionamento/);
    let gates = 0;
    const start = lines.length;
    const file = path.join(f.root, ".harness/runs/3-insights/tasks/feature/comparison.json");
    const saved = readFileSync(file, "utf8");
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" }, gatesOnly: true, gate: () => { gates++; return Promise.resolve({ code: 0, stdout: "passed", stderr: "", timedOut: false }); } });
    assert.equal(gates, 5);
    assert.equal(f.calls.length, calls);
    assert.equal(readFileSync(file, "utf8"), saved);
    assert.ok(lines.slice(start).some(line => line.includes("Verificações locais concluídas para A") && line.includes("julgamentos salvos reprovaram") && line.includes("ainda não chegou à avaliação manual")));
    assert.equal(f.events().filter(event => event.type === "human_revision.completed").length, 1);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

async function commitManualEdit(f: Awaited<ReturnType<typeof fixture>>, content = 'export const value = 99;\n') {
  const tree = path.join(f.root, '.harness/worktrees/feature-A');
  writeFileSync(path.join(tree, 'app/model.ts'), content);
  await checked(['git', 'add', 'app/model.ts'], tree);
  await checked(['git', '-c', 'user.name=Manual', '-c', 'user.email=manual@localhost', 'commit', '-m', 'manual correction'], tree);
  writeFileSync(path.join(f.root, 'revisao-manual-feature-A.md'), '# Manual correction\nUpdated read validation. Check current code and gates.\n');
  return checked(['git', 'rev-parse', 'HEAD'], tree);
}

await test('manual review prepares gates then calls only judges, preserves feedback and binds current facts', async context => {
  captureLogs(context);
  const f = await fixture('legacy');
  try {
    await runTask(f.root, 'feature', f.hooks);
    const originalForm = readFileSync(path.join(f.root, 'avaliacao-feature.md'), 'utf8');
    const revision = await commitManualEdit(f);
    const before = f.calls.length;
    let gates = 0;
    await runTask(f.root, 'feature', { ...f.hooks, humanRevision: { candidateId: 'A', manual: true, checkOnly: true } });
    await runTask(f.root, 'feature', { ...f.hooks, humanRevision: { candidateId: 'A', manual: true }, gatesOnly: true, gate: () => { gates++; return Promise.resolve({ code: 0, stdout: 'current gates passed', stderr: '', timedOut: false }); } });
    assert.equal(gates, 5);
    assert.equal(f.calls.length, before);
    assert.equal(f.events().filter(event => event.type === 'human_revision.started').length, 0);
    const originalWorker = f.hooks.worker; assert.ok(originalWorker);
    const prompts: string[] = [];
    const hooks = { ...f.hooks, humanRevision: { candidateId: 'A', manual: true }, gate: () => Promise.reject(new Error('cached verified gates must be reused')), worker: (options: Parameters<typeof originalWorker>[0]) => { assert.equal(options.role, 'judge'); prompts.push(options.prompt); return originalWorker(options); } };
    await runTask(f.root, 'feature', hooks);
    assert.deepEqual(f.calls.slice(before), ['j1', 'j2']);
    assert.ok(prompts.every(prompt => prompt.includes('FATOS ATUAIS DA REVISÃO') && prompt.includes('HISTÓRICO / DIRECIONAMENTO ORIGINAL') && prompt.includes(revision)));
    assert.equal(readFileSync(path.join(f.root, 'avaliacao-feature.md'), 'utf8'), originalForm);
    assert.ok(f.events().some(event => event.type === 'candidate.manual_intervention'));
    const count = f.calls.length;
    await runTask(f.root, 'feature', hooks);
    assert.equal(f.calls.length, count);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test('failed manual local preparation opens no paid request and can be corrected at a new commit', async context => {
  const lines = captureLogs(context);
  const f = await fixture('legacy');
  try {
    await runTask(f.root, 'feature', f.hooks);
    await commitManualEdit(f);
    const before = f.calls.length;
    await runTask(f.root, 'feature', { ...f.hooks, humanRevision: { candidateId: 'A', manual: true }, gatesOnly: true, gate: () => Promise.resolve({ code: 1, stdout: 'needs another local fix', stderr: '', timedOut: false }) });
    assert.equal(f.events().filter(event => event.type === 'human_revision.started').length, 0);
    assert.match(lines.at(-1) ?? '', /🤖 O agente orquestrador deve diagnosticar/);
    assert.match(lines.at(-1) ?? '', /review feature A --gates-only/);
    assert.doesNotMatch(lines.at(-1) ?? '', /revise feature/);
    await commitManualEdit(f, 'export const value = 100;\n');
    await runTask(f.root, 'feature', { ...f.hooks, humanRevision: { candidateId: 'A', manual: true }, gatesOnly: true });
    assert.equal(f.calls.length, before);
    assert.equal(f.events().filter(event => event.type === 'human_revision.started').length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test('storage completion delegates technical review to the agent and never asks the operator to test screens', async context => {
  const lines = captureLogs(context);
  const f = await fixture('legacy', '4-curadoria', 'curation-storage');
  try {
    await runTask(f.root, 'curation-storage', f.hooks);
    const terminal = lines.join('\n');
    assert.match(terminal, /Tarefa pronta para revisão técnica do agente/);
    assert.match(terminal, /🤖 Próximo passo do agente orquestrador:/);
    assert.match(terminal, /👤 Aguarde a recomendação técnica/);
    assert.doesNotMatch(terminal, /abra avaliacao-curation-storage.md e avalie|harness preview/);
    const document = readFileSync(path.join(f.root, 'avaliacao-curation-storage.md'), 'utf8');
    assert.match(document, /Revisão técnica do agente/);
    assert.match(document, /Parecer técnico do agente/);
    assert.doesNotMatch(document, /127\.0\.0\.1|Qual versão facilita|harness preview|Após testar/);
    assert.equal(f.calls.length, 4);
    assert.equal(f.events().filter(event => event.type === 'task.accepted').length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test('occupied gate ports block before implementation or repairs and leave the owner running', async context => {
  captureLogs(context);
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address(); assert.ok(address && typeof address !== 'string');
  const f = await fixture('legacy', '3-insights', 'feature', address.port);
  try {
    await assert.rejects(runTask(f.root, 'feature', f.hooks), error => error instanceof Error && error.message.includes('Ambiente bloqueado'));
    assert.deepEqual(f.calls, []);
    assert.equal(f.events().filter(event => ['candidate.repair_started', 'budget.reserved'].includes(event.type)).length, 0);
    assert.equal(server.listening, true);
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await runTask(f.root, 'feature', f.hooks);
    assert.deepEqual(f.calls, ['a', 'b', 'j1', 'j2']);
  } finally {
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    rmSync(f.repo, { recursive: true, force: true });
  }
});

await test('a gate startup race pauses without paid repair and resume locally revalidates the saved environment failure', async context => {
  const lines = captureLogs(context);
  const f = await fixture('legacy');
  let blocked = true;
  const gate = (command: string[]) => Promise.resolve(command[1] === 'test:e2e:emulators' && blocked ? { code: 1, stdout: 'Port 8123 is not open on localhost\nError: Could not start emulator hub, port taken.', stderr: '', timedOut: false } : { code: 0, stdout: 'passed', stderr: '', timedOut: false });
  try {
    await assert.rejects(runTask(f.root, 'feature', { ...f.hooks, gate }), /Ambiente bloqueado/);
    assert.deepEqual(f.calls, ['a']);
    assert.equal(f.events().filter(event => event.type === 'candidate.repair_started').length, 0);
    blocked = false;
    await runTask(f.root, 'feature', { ...f.hooks, gate, gatesOnly: true });
    assert.deepEqual(f.calls, ['a']);
    assert.ok(lines.some(line => line.includes('Candidatos ainda não implementados: B')));
    await runTask(f.root, 'feature', { ...f.hooks, gate });
    assert.deepEqual(f.calls, ['a', 'b', 'j1', 'j2']);
    assert.equal(f.events().filter(event => event.type === 'candidate.repair_started').length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test('validated A with B missing preflights the remaining round and explains funding without starting B', async context => {
  const lines = captureLogs(context);
  const f = await fixture('legacy');
  try {
    const tree = path.join(f.root, '.harness/worktrees/feature-A');
    await checked(['git', 'worktree', 'add', '--detach', tree, 'HEAD'], f.repo);
    const revision = await checked(['git', 'rev-parse', 'HEAD'], tree);
    const dir = path.join(f.root, '.harness/runs/3-insights/tasks/feature/A');
    atomicJson(path.join(dir, 'candidate.json'), { id: 'A', cwd: path.join(tree, 'app'), revision, diff: '', gatesPassed: true });
    atomicJson(path.join(dir, 'gates.json'), [{ command: 'lint', code: 0, stdout: 'passed', stderr: '', timedOut: false }]);
    const store = new EventStore(path.join(f.root, '.harness/runs/3-insights'));
    new Budget(store, 13000000n).reserve('past', '10500000'); store.close();
    await runTask(f.root, 'feature', { ...f.hooks, gatesOnly: true });
    const summary = lines.at(-1) ?? '';
    assert.match(summary, /Candidatos ainda não implementados: B/);
    assert.match(summary, /Reserva essencial máxima: US\$ 7\.00/);
    assert.match(summary, /disponível: US\$ 2\.50/);
    assert.match(summary, /Adicional proposto para cobrir o bloco: US\$ 4\.50/);
    assert.match(summary, /budget add 4.50/);
    assert.deepEqual(f.calls, []);
    await assert.rejects(runTask(f.root, 'feature', f.hooks), /Bloco financeiro/);
    assert.deepEqual(f.calls, []);
    const configFile = path.join(f.root, 'harness.config.json');
    const config = configSchema.parse(JSON.parse(readFileSync(configFile, 'utf8')));
    config.budget.limitMicros = '17500000'; atomicJson(configFile, config);
    const fundedStart = lines.length;
    await runTask(f.root, 'feature', f.hooks);
    assert.deepEqual(f.calls, ['b', 'j1', 'j2']);
    assert.doesNotMatch(lines.slice(fundedStart).join('\n'), /Você precisa iniciar a continuação|nada continuará sozinho/);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("failed limited human partial blocks on gates and manual takeover never repeats the implementer", async context => {
  captureLogs(context);
  const { ExecutionLimitError } = await import("../src/turn-limit.js");
  const { OperatorPause } = await import("../src/operator-pause.js");
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const original = f.hooks.worker; assert.ok(original);
    const hooks = { ...f.hooks, humanRevision: { candidateId: "A" },
      gate: () => Promise.resolve({ code: 1, stdout: "contract failed", stderr: "", timedOut: false }),
      worker: async (options: Parameters<typeof original>[0]) => {
        await original(options);
        throw new ExecutionLimitError("Individual cap", { alias: "a", role: "human-revision", reason: "cost", reservationMicros: "250000", timeoutMinutes: 10, estimatedCostUsd: 0.26, correction: true });
      } };
    const before = f.calls.length;
    await assert.rejects(runTask(f.root, "feature", hooks), error => error instanceof OperatorPause && error.block.kind === "gates");
    assert.deepEqual(f.calls.slice(before), ["a"]);
    await commitManualEdit(f);
    const manual = { ...f.hooks, humanRevision: { candidateId: "A", manual: true }, gatesOnly: true };
    await runTask(f.root, "feature", { ...manual, gate: hooks.gate });
    assert.equal(f.events().filter(event => event.type === "human_revision.superseded").length, 0);
    await runTask(f.root, "feature", manual);
    assert.equal(f.calls.length, before + 1);
    assert.equal(f.events().filter(event => event.type === "human_revision.superseded").length, 1);
    assert.equal(f.events().filter(event => event.type === "human_revision.completed").length, 0);
    await assert.rejects(runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" } }), /substituída por uma correção manual/);
    await runTask(f.root, "feature", { ...manual, gatesOnly: false });
    assert.deepEqual(f.calls.slice(before), ["a", "j1", "j2"]);
    assert.ok(f.events().some(event => event.type === "candidate.manual_intervention"));
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("manual test approval after a completed model review routes back to manual validation", async context => {
  const lines = captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    await runTask(f.root, "feature", { ...f.hooks, humanRevision: { candidateId: "A" } });
    await commitManualEdit(f);
    const tree = path.join(f.root, ".harness/worktrees/feature-A");
    writeFileSync(path.join(tree, "app/model.spec.ts"), "it('works',()=>{expect(value).toBe(99);});\n");
    await checked(["git", "add", "app/model.spec.ts"], tree);
    await checked(["git", "-c", "user.name=Manual", "-c", "user.email=manual@localhost", "commit", "-m", "update exact expectation"], tree);
    const revision = await checked(["git", "rev-parse", "HEAD"], tree);
    const before = f.calls.length;
    const hooks = { ...f.hooks, humanRevision: { candidateId: "A", manual: true }, gatesOnly: true };
    await assert.rejects(runTask(f.root, "feature", hooks), /Alterações intencionais de assertions/);
    await approveTestAmendments(f.root, "feature", "A", revision);
    assert.match(lines.at(-1) ?? "", /review feature A --gates-only/);
    await runTask(f.root, "feature", hooks);
    assert.equal(f.calls.length, before);
    const candidate = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/A/candidate.json"), "utf8")) as { gatesPassed: boolean };
    assert.equal(candidate.gatesPassed, true);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("both implementers and judges receive the accepted ADR baseline; reviews record compliance and resumes keep the frozen rules", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    mkdirSync(path.join(f.root, "standards"));
    const file = path.join(f.root, "standards/APP-001.md");
    writeFileSync(file, '<!-- ADR {"id":"APP-001","status":"accepted","scope":"application","acceptedAt":"2026-11-29","evidencePaths":["model.ts"]} -->\nKeep the model value valid.\n');
    const configFile = path.join(f.root, "harness.config.json"); const config = configSchema.parse(JSON.parse(readFileSync(configFile, "utf8"))); config.adrs = { applicationDirectory: "standards" }; atomicJson(configFile, config);
    const original = f.hooks.worker; assert.ok(original);
    const prompts: string[] = [];
    const hooks = { ...f.hooks, worker: async (options: Parameters<typeof original>[0]) => {
      prompts.push(options.prompt); assert.match(options.prompt, /APP-001/);
      const result = await original(options);
      if (options.role !== "judge") { assert.match(options.prompt, /ADRs OBRIGATÓRIOS/); return result; }
      assert.match(options.prompt, /AVALIAÇÃO OBRIGATÓRIA DE ADRs/);
      const response = JSON.parse(result.text) as { candidates: { adrCompliance?: unknown[] }[] };
      for (const candidate of response.candidates) candidate.adrCompliance = [{ adrId: "APP-001", status: "compliant", evidence: "app/model.ts:1 valid value", reason: "The current value is valid." }];
      return { ...result, text: JSON.stringify(response) };
    } };
    await runTask(f.root, "feature", hooks);
    assert.equal(prompts.length, 4); const count = f.calls.length;
    const manifest = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/manifest.json"), "utf8")) as { adrPolicyVersion: number; adrContextHash: string };
    assert.equal(manifest.adrPolicyVersion, 1); assert.ok(manifest.adrContextHash);
    assert.match(readFileSync(path.join(f.root, "aderencia-adrs-feature.md"), "utf8"), /Conforme/);
    assert.match(readFileSync(path.join(f.root, "avaliacao-feature.md"), "utf8"), /aderencia-adrs-feature.md/);
    writeFileSync(file, "A new proposal must not mutate the already pinned task context.");
    await runTask(f.root, "feature", hooks); assert.equal(f.calls.length, count);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("rebase replays a gate-approved candidate on newer code, stops on conflict and integrates only with --rebased", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    const rebaseHooks = { environment: f.hooks.environment, install: f.hooks.install, gate: f.hooks.gate };
    await assert.rejects(rebaseCandidate(f.root, "feature", "B", rebaseHooks), /não mudou desde a base/);
    await assert.rejects(acceptTask(f.root, "feature", "B", false, true), /Nenhum rebase registrado/);
    writeFileSync(path.join(f.repo, "app", "other.ts"), "export const other = 1;\n");
    await checked(["git", "add", "app/other.ts"], f.repo);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "--quiet", "-m", "other task"], f.repo);
    await assert.rejects(acceptTask(f.root, "feature", "B"), /Aplicação mudou desde os gates/);
    await rebaseCandidate(f.root, "feature", "B", rebaseHooks);
    assert.equal(f.events().filter(event => event.type === "candidate.rebased").length, 1);
    await acceptTask(f.root, "feature", "B", false, true);
    const accepted = f.events().filter(event => event.type === "task.accepted");
    assert.equal(accepted.length, 1);
    assert.ok((accepted[0]?.payload as Record<string, unknown>).rebase);
    assert.equal(readFileSync(path.join(f.repo, "app", "other.ts"), "utf8"), "export const other = 1;\n");
    assert.match(readFileSync(path.join(f.repo, "app", "model.ts"), "utf8"), /export const value = \d+;/);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("rebase stops without integrating when the candidate conflicts with newer code", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await runTask(f.root, "feature", f.hooks);
    writeFileSync(path.join(f.repo, "app", "model.ts"), "export const value = 999;\n");
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "--quiet", "-am", "conflicting task"], f.repo);
    await assert.rejects(rebaseCandidate(f.root, "feature", "B", { environment: f.hooks.environment, install: f.hooks.install, gate: f.hooks.gate }), /Conflito ao replicar/);
    assert.equal(f.events().filter(event => event.type === "candidate.rebased" || event.type === "task.accepted").length, 0);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});
