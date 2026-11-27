import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { judgePacket, mayReserveAuxiliary, allocateJudgeBudgets } from "../src/judge-packet.js";
import { checked } from "../src/process.js";

await test("judge packet uses committed source even if the working file changes and lists deletions", async () => {
  const repo = mkdtempSync(path.join(tmpdir(), "judge-packet-"));
  try {
    mkdirSync(path.join(repo, "app"));
    writeFileSync(path.join(repo, "app/old.ts"), "export const old = true;\n");
    await checked(["git", "init", "--quiet"], repo);
    await checked(["git", "add", "."], repo);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@local", "commit", "-qm", "base"], repo);
    const base = await checked(["git", "rev-parse", "HEAD"], repo);
    rmSync(path.join(repo, "app/old.ts"));
    writeFileSync(path.join(repo, "app/model.ts"), "export const value = 2;\n");
    await checked(["git", "add", "."], repo);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@local", "commit", "-qm", "candidate"], repo);
    const revision = await checked(["git", "rev-parse", "HEAD"], repo);
    writeFileSync(path.join(repo, "app/model.ts"), "uncommitted change");
    const packet = await judgePacket(repo, base, revision, "app", [{ command: "test", code: 0 }]);
    assert.equal(packet.sources[0]?.content, "export const value = 2;");
    assert.ok(packet.changedPaths.includes("app/old.ts"));
    assert.equal(packet.sources.some(file => file.path === "app/old.ts"), false);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

await test("auxiliary calls cannot take funds needed by the next mandatory judgment", () => {
  assert.equal(mayReserveAuxiliary("400000", "400000"), false);
  assert.equal(mayReserveAuxiliary("450000", "400000"), true);
  assert.equal(mayReserveAuxiliary("0", "0"), false);
});


await test("pending judges share the remaining budget below route maxima without changing the stage cap", () => {
  assert.deepEqual(allocateJudgeBudgets("400000", ["400000", "400000"]), [200000n, 200000n]);
  assert.deepEqual(allocateJudgeBudgets("800000", ["400000", "400000"]), [400000n, 400000n]);
  assert.throws(() => allocateJudgeBudgets("100000", ["400000", "400000"]), /Saldo insuficiente/);
});
