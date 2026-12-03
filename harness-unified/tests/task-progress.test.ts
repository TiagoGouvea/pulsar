import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { planSchema } from "../src/config/schema.js";
import { taskProgress } from "../src/task-progress.js";
import { atomicJson } from "../src/state/store.js";

const tasks = [{ id: "foundation", stageId: "stage", title: "Foundation", description: "Foundation", criteria: ["Validated"], weightPercent: 70 }, { id: "ui", stageId: "stage", title: "UI", description: "UI", criteria: ["Validated"], weightPercent: 30 }];
await test("accepted scope uses planned weights, ignores duplicate/foreign acceptances and does not estimate partial work", () => {
  const plan = planSchema.parse({ schemaVersion: 1, tasks });
  const result = taskProgress("/unused", plan.tasks, new Set(["foundation", "foundation", "other-stage"]));
  assert.equal(result.acceptedPercent, 70);
  assert.equal(result.acceptedTasks, 1);
  assert.equal(result.source, "plan");
  assert.equal(taskProgress("/unused", plan.tasks, new Set()).acceptedPercent, 0);
});
await test("partial, excessive, zero and missing percentage allocations are rejected when planning weights", () => {
  for (const entries of [[{ ...tasks[0], weightPercent: 0 }, tasks[1]], [{ ...tasks[0], weightPercent: 80 }, tasks[1]], [tasks[0], { ...tasks[1], weightPercent: undefined }]]) assert.equal(planSchema.safeParse({ schemaVersion: 1, tasks: entries }).success, false);
});
await test("legacy presentation metadata preserves the pinned plan and requires exact coverage", () => {
  const root = mkdtempSync(path.join(tmpdir(), "scope-weights-"));
  try {
    const plan = planSchema.parse({ schemaVersion: 1, tasks: tasks.map(task => ({ ...task, weightPercent: undefined })) });
    const file = path.join(root, "plan.json"); atomicJson(file, plan);
    const original = readFileSync(file, "utf8");
    assert.equal(taskProgress(root, plan.tasks, new Set(["foundation"])).source, "equal-legacy");
    const metadata = { schemaVersion: 1, stageId: "stage", tasks: tasks.map(task => ({ taskId: task.id, weightPercent: task.weightPercent, reason: "Relative scope" })) };
    atomicJson(path.join(root, "stages/stage/task-weights.json"), metadata);
    assert.equal(taskProgress(root, plan.tasks, new Set(["foundation"])).acceptedPercent, 70);
    assert.equal(readFileSync(file, "utf8"), original);
    atomicJson(path.join(root, "stages/stage/task-weights.json"), { ...metadata, tasks: [metadata.tasks[0], metadata.tasks[0]] });
    assert.throws(() => taskProgress(root, plan.tasks, new Set()), /exatamente/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
