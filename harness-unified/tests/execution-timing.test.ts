import { test } from "node:test";
import assert from "node:assert/strict";
import { ExecutionTiming } from "../src/execution-timing.js";
import { processCommand } from "../src/process.js";
import { configSchema } from "../src/config/schema.js";
import { inspectTaskSize } from "../src/task-sizing.js";
import { readFileSync } from "node:fs";
import path from "node:path";

await test("only recent distinct progress extends the deadline, up to 45 minutes", () => {
  let now = 0;
  const timing = new ExecutionTiming(30 * 60_000, true, () => now);
  timing.setPhase("primary");
  const edit = (id: string) => {
    timing.event({ type: "tool_execution_start", toolCallId: id, toolName: "edit", args: { patch: id } });
    timing.event({ type: "tool_execution_end", toolCallId: id, toolName: "edit", isError: false });
  };
  for (const minute of [30, 35, 40]) {
    now = minute * 60_000 - 1000; edit(String(minute)); now += 1000;
    assert.equal(timing.extend(), 300_000);
  }
  now = 45 * 60_000; edit("45");
  assert.equal(timing.extend(), undefined);
  assert.equal(timing.snapshot().effectiveLimitMs, 45 * 60_000);
  assert.equal(timing.snapshot().extensions, 3);
});

await test("heartbeat, failed edits, duplicate mutations and auxiliary phases cannot renew forever", () => {
  let now = 0;
  const timing = new ExecutionTiming(1_800_000, true, () => now);
  timing.setPhase("primary");
  now = 1_800_000;
  timing.event({ type: "message_update" });
  assert.equal(timing.extend(), undefined);
  timing.event({ type: "tool_execution_start", toolCallId: "a", toolName: "edit", args: { patch: "a" } });
  timing.event({ type: "tool_execution_end", toolCallId: "a", toolName: "edit", isError: true });
  assert.equal(timing.extend(), undefined);
  timing.event({ type: "tool_execution_end", toolCallId: "a", toolName: "edit", isError: false });
  timing.setPhase("reflection");
  assert.equal(timing.extend(), undefined);
  const fixed = new ExecutionTiming(600_000, false, () => now);
  fixed.setPhase("primary");
  fixed.event({ type: "item.completed", item: { type: "file_change", id: "x", changes: ["a"] } });
  assert.equal(fixed.extend(), undefined);
});

await test("overlapping tools have distinct wall and summed durations, with request and phase timings", () => {
  let now = 0;
  const timing = new ExecutionTiming(1000, true, () => now);
  now = 10; timing.setPhase("primary"); timing.startRequest();
  now = 20; timing.event({ type: "message_update" });
  now = 30; timing.event({ type: "message_end", message: { role: "assistant", stopReason: "toolUse" } });
  timing.event({ type: "tool_execution_start", toolCallId: "a", toolName: "read" });
  now = 40; timing.event({ type: "tool_execution_start", toolCallId: "b", toolName: "read" });
  now = 60; timing.event({ type: "tool_execution_end", toolCallId: "a" });
  now = 70; timing.event({ type: "tool_execution_end", toolCallId: "b" });
  timing.setPhase("reflection"); now = 80;
  const report = timing.snapshot();
  assert.equal(report.toolWallMs, 40);
  assert.equal(report.toolSummedMs, 60);
  assert.equal(report.requests[0]?.firstEventMs, 10);
  assert.equal(report.requests[0].durationMs, 20);
  assert.deepEqual(report.phases.map(p => p.durationMs), [10, 60, 10]);
  assert.equal(report.distinctMutations, 0);
});

await test("CLI subprocess survives one authorized deadline extension", async () => {
  let checks = 0;
  const result = await processCommand([process.execPath, "-e", "setTimeout(() => process.stdout.write('done'), 180)"], process.cwd(), "", 100, process.env, undefined, () => { checks += 1; return checks === 1 ? 1000 : undefined; });
  assert.equal(result.timedOut, false);
  assert.equal(result.code, 0);
  assert.equal(result.stdout, "done");
  assert.equal(checks, 1);
});

await test("judge aliases cannot bypass the different-family requirement", () => {
  const raw = JSON.parse(readFileSync(path.join(import.meta.dirname, "../harness.config.json"), "utf8")) as { models: Record<string, { family: string }> };
  const config = configSchema.parse(raw);
  const policy = config.roles.implementer;
  assert.ok(policy);
  const coder = config.models[policy.models[0] ?? ""];
  const judge = config.models[policy.judges[0] ?? ""];
  assert.ok(coder); assert.ok(judge);
  judge.modelId = coder.modelId;
  judge.family = "different-label";
  assert.throws(() => configSchema.parse(config), /outra família/);
});

await test("task sizing flags oversized plans without rewriting tasks", () => {
  const task = { id: "task", criteria: Array.from({ length: 7 }, (_, i) => String(i)) } as Parameters<typeof inspectTaskSize>[0];
  assert.equal(inspectTaskSize(task).action, "split");
  assert.equal(task.criteria.length, 7);
  assert.equal(inspectTaskSize({ ...task, criteria: ["one"] }).action, "review-for-grouping");
  assert.equal(inspectTaskSize({ ...task, criteria: ["one", "two", "three"] }).action, "review-boundaries");
});

await test("repeating the same edit is activity but cannot refresh old progress", () => {
  let now = 0;
  const timing = new ExecutionTiming(1_800_000, true, () => now);
  timing.setPhase("primary");
  const edit = () => {
    timing.event({ type: "tool_execution_start", toolCallId: "x", toolName: "edit", args: { patch: "same" } });
    timing.event({ type: "tool_execution_end", toolCallId: "x", toolName: "edit", isError: false });
  };
  edit(); now = 1_800_000; edit();
  assert.equal(timing.extend(), undefined);
  assert.equal(timing.snapshot().distinctMutations, 1);
});
