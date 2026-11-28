import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { approveTestAmendments } from "../src/test-amendments.js";
import { runTask, acceptTask } from "../src/runner.js";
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
async function fixture(mode: Mode, stageId = "3-insights") {
  const repo = realpathSync(mkdtempSync(path.join(tmpdir(), "unified-runner-")));
  const root = path.join(repo, "harness");
  mkdirSync(root);
  mkdirSync(path.join(repo, "app"));
  writeFileSync(path.join(repo, ".gitignore"), ".harness\n");
  writeFileSync(path.join(repo, "app", "model.ts"), "export const value = 0;\n");
  writeFileSync(path.join(repo, "app", "model.spec.ts"), "it('works',()=>{expect(value).toBe(1);});\n");
  const models = Object.fromEntries(["a", "b", "j1", "j2"].map(alias => [alias, { adapter: "codex", modelId: alias, family: alias, reservationMicros: alias === "b" ? "2000000" : alias.startsWith("j") ? "400000" : "1500000" }]));
  atomicJson(path.join(root, "harness.config.json"), { schemaVersion: 1, project: { id: "fixture", workspace: "../app" }, models, roles: { implementer: { mode: "compare", models: ["a", "b"], judges: ["j1", "j2"] } }, budget: { limitMicros: "13000000" } });
  atomicJson(path.join(root, "plan.json"), { schemaVersion: 1, tasks: [{ id: "feature", stageId, title: "Feature", description: "Implement", criteria: ["Works"] }] });
  await checked(["git", "init", "--quiet"], repo);
  await checked(["git", "add", "."], repo);
  await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "--quiet", "-m", "baseline"], repo);
  const calls: string[] = [];
  const hooks: Parameters<typeof runTask>[2] = {
    environment: () => Promise.resolve(process.env),
    install: () => Promise.resolve(),
    gate: (command, cwd) => Promise.resolve({ code: command[1] === "lint" && ["gate-rejects", "weakens-tests", "repair-interrupted"].includes(mode) && cwd.includes("feature-A") ? 1 : 0, stdout: "gate output", stderr: "", timedOut: false }),
    worker: options => {
      calls.push(options.alias);
      if (["implementer", "human-revision"].includes(options.role)) {
        if (mode === "weakens-tests" && options.alias === "a" && options.limits) writeFileSync(path.join(options.cwd, "model.spec.ts"), "it('works',()=>{expect(value).toBeGreaterThan(0);});\n");
        writeFileSync(path.join(options.cwd, "model.ts"), `export const value = ${calls.length};\n`);
        if (mode === "initial-interrupted" && options.alias === "a" && !options.limits) return Promise.reject(new Error("Limite de tempo atingido"));
        if (mode === "repair-interrupted" && options.alias === "a" && calls.filter(alias => alias === "a").length === 3) return Promise.reject(new Error("Limite de custo atingido"));
        return Promise.resolve({ callId: "mock", text: '{"summary":"done"}' });
      }
      return Promise.resolve({ callId: "mock", text: JSON.stringify({ judge: options.alias, candidates: ["A", "B"].filter(id => (JSON.parse(readFileSync(path.join(root, `.harness/runs/${stageId}/tasks/feature`, id, "candidate.json"), "utf8")) as { gatesPassed: boolean }).gatesPassed).map(id => ({ id, eligible: id !== "A" || mode !== "judge-rejects", findings: id === "A" && mode === "judge-rejects" ? [{ criterion: "Works", severity: "major", evidence: "model.ts", description: "Missing behavior" }] : [] })), preference: "B", reason: "Verified fixture" }) });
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
    await runTask(f.root, "feature", f.hooks);
    assert.equal(f.calls.filter(alias => alias === "a").length, 1);
    assert.equal(f.events().filter(event => event.type === "candidate.repair_started" && event.payload.candidateId === "A").length, 1);
    const candidate = JSON.parse(readFileSync(path.join(dir, "candidate.json"), "utf8")) as { gatesPassed: boolean };
    assert.equal(candidate.gatesPassed, true);
    assert.ok(lines.some(line => line.includes("CORREÇÃO 1/2")));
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


await test("test protection keeps its original baseline across both repair rounds", async context => {
  captureLogs(context);
  const f = await fixture("weakens-tests");
  try {
    await runTask(f.root, "feature", f.hooks);
    const gates = JSON.parse(readFileSync(path.join(f.root, ".harness/runs/3-insights/tasks/feature/A/gates.json"), "utf8")) as { command: string; code: number }[];
    assert.equal(gates[0]?.command, "test-protection");
    assert.equal(gates[0].code, 1);
    assert.equal(f.calls.filter(alias => alias === "a").length, 3);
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
    await assert.rejects(runTask(f.root, "feature", hooks), /Tarefa não iniciada/);
    assert.equal(f.calls.length, 0);
    assert.equal(f.events().filter(event => event.type === "budget.reserved").length, 0);
    assert.equal(existsSync(path.join(f.root, ".harness/worktrees")), false);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});


await test("all candidates failing gates cause no paid judgments", async context => {
  captureLogs(context);
  const f = await fixture("legacy");
  try {
    await assert.rejects(runTask(f.root, "feature", { ...f.hooks, gate: () => Promise.resolve({ code: 1, stdout: "bad syntax", stderr: "", timedOut: false }) }), /nenhum julgador será chamado/);
    assert.ok(!f.calls.includes("j1") && !f.calls.includes("j2"));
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
