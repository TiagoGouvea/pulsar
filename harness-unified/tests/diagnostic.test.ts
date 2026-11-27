import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checked } from "../src/process.js";
import { prepareDiagnosticA } from "../src/diagnostic.js";
import { atomicJson } from "../src/state/store.js";

async function fixture() {
  const repo = realpathSync(mkdtempSync(path.join(tmpdir(), "harness-diagnostic-")));
  const root = path.join(repo, "harness");
  const model = "export const engine = 1;\n";
  mkdirSync(path.join(repo, "app/src/features/stats"), { recursive: true });
  mkdirSync(path.join(repo, "app/functions"));
  mkdirSync(root);
  writeFileSync(path.join(repo, ".gitignore"), ".harness\nnode_modules\n");
  writeFileSync(path.join(repo, "app/src/features/stats/model.ts"), model);
  writeFileSync(path.join(repo, "app/src/view.ts"), "export const label = 'original';\n");
  writeFileSync(path.join(repo, "app/functions/package.json"), "{}\n");
  atomicJson(path.join(root, "harness.config.json"), { schemaVersion: 1, project: { id: "fixture", workspace: "../app" }, models: {}, roles: {}, budget: { limitMicros: "15000000" } });
  await checked(["git", "init", "--quiet"], repo);
  await checked(["git", "add", "."], repo);
  await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "--quiet", "-m", "base"], repo);
  const revision = await checked(["git", "rev-parse", "HEAD"], repo);
  const source = path.join(root, ".harness/worktrees/statistics-A");
  await checked(["git", "worktree", "add", "--detach", source, revision], repo);
  const cwd = path.join(source, "app");
  atomicJson(path.join(root, ".harness/runs/3-insights/tasks/statistics/comparison.json"), { candidates: [{ id: "A", cwd, revision }] });
  mkdirSync(path.join(root, "manual-fixes"));
  const patch = "diff --git a/app/src/view.ts b/app/src/view.ts\n--- a/app/src/view.ts\n+++ b/app/src/view.ts\n@@ -1 +1 @@\n-export const label = 'original';\n+export const label = 'diagnostic';\n";
  writeFileSync(path.join(root, "manual-fixes/statistics-A-dashboard.patch"), patch);
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");
  atomicJson(path.join(root, "manual-fixes/statistics-A-dashboard.json"), { sourceRevision: revision, patchSha256: hash(patch), originalModelSha256: hash(model), files: ["app/src/view.ts"] });
  return { repo, root, source: cwd, revision };
}

await test("manual diagnostic patch is isolated and idempotent, preserving original source and judgment", async () => {
  const f = await fixture();
  try {
    const comparison = path.join(f.root, ".harness/runs/3-insights/tasks/statistics/comparison.json");
    const before = readFileSync(comparison, "utf8");
    const cwd = await prepareDiagnosticA(f.root);
    assert.match(readFileSync(path.join(cwd, "src/view.ts"), "utf8"), /diagnostic/);
    assert.match(readFileSync(path.join(f.source, "src/view.ts"), "utf8"), /original/);
    assert.equal(await prepareDiagnosticA(f.root), cwd);
    assert.equal(readFileSync(comparison, "utf8"), before);
    assert.equal(await checked(["git", "rev-parse", "HEAD"], f.source), f.revision);
    assert.equal(await checked(["git", "status", "--porcelain", "--", "."], f.source), "");
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("conflicting diagnostic edits are preserved rather than reset", async () => {
  const f = await fixture();
  try {
    const cwd = await prepareDiagnosticA(f.root);
    const file = path.join(cwd, "src/view.ts");
    writeFileSync(file, "custom user changes\n");
    await assert.rejects(prepareDiagnosticA(f.root), /divergiu/);
    assert.equal(readFileSync(file, "utf8"), "custom user changes\n");
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("original changes after judgment block the manual patch without overwriting them", async () => {
  const f = await fixture();
  try {
    writeFileSync(path.join(f.source, "src/view.ts"), "human edits\n");
    await assert.rejects(prepareDiagnosticA(f.root), /alterado após julgamento/);
    assert.equal(readFileSync(path.join(f.source, "src/view.ts"), "utf8"), "human edits\n");
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});

await test("formula changes in the diagnostic copy cannot be presented as original A output", async () => {
  const f = await fixture();
  try {
    const cwd = await prepareDiagnosticA(f.root);
    writeFileSync(path.join(cwd, "src/features/stats/model.ts"), "modified formula\n");
    await assert.rejects(prepareDiagnosticA(f.root), /motor da cópia/);
  } finally { rmSync(f.repo, { recursive: true, force: true }); }
});
