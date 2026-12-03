import { test } from "node:test";
import { createHash } from "node:crypto";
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
  assert.deepEqual(allocateJudgeBudgets("300000", ["100000", "200000"]), [100000n, 200000n]);
  assert.throws(() => allocateJudgeBudgets("300000", ["0", "200000"]), /Saldo insuficiente/);
  assert.throws(() => allocateJudgeBudgets("100000", ["400000", "400000"]), /Saldo insuficiente/);
});

await test("Markdown context is committed, includes unchanged standards, distinguishes candidate changes and preserves v1", async () => {
  const repo = mkdtempSync(path.join(tmpdir(), "judge-docs-"));
  try {
    mkdirSync(path.join(repo, "app/docs/adr"), { recursive: true });
    writeFileSync(path.join(repo, "app/AGENTS.md"), "English code.\n");
    writeFileSync(path.join(repo, "app/docs/DECISIONS.md"), "Keep immutable snapshots.\n");
    writeFileSync(path.join(repo, "app/docs/adr/001.md"), "Status: accepted.\n");
    writeFileSync(path.join(repo, "app/docs/deleted.md"), "Original contract.\n");
    writeFileSync(path.join(repo, "unrelated.md"), "Other project, never part of the packet.");
    await checked(["git", "init", "--quiet"], repo);
    await checked(["git", "add", "."], repo);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@local", "commit", "-qm", "baseline"], repo);
    const base = await checked(["git", "rev-parse", "HEAD"], repo);
    writeFileSync(path.join(repo, "app/docs/DECISIONS.md"), "Candidate tries to remove immutability.\n");
    writeFileSync(path.join(repo, "app/docs/adr/proposed.md"), "Status: proposed.\n");
    rmSync(path.join(repo, "app/docs/deleted.md"));
    await checked(["git", "add", "."], repo);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@local", "commit", "-qm", "candidate"], repo);
    const revision = await checked(["git", "rev-parse", "HEAD"], repo);
    writeFileSync(path.join(repo, "app/AGENTS.md"), "Uncommitted content must never leak.");
    const packet = await judgePacket(repo, base, revision, "app", []);
    assert.equal(packet.version, 2); assert.ok(packet.documents);
    assert.equal(packet.documents.find(doc => doc.path === "app/AGENTS.md")?.content, "English code.\n");
    assert.equal(packet.documents.find(doc => doc.path.endsWith("001.md"))?.state, "unchanged");
    const changed = packet.documents.find(doc => doc.path.endsWith("DECISIONS.md"));
    assert.equal(changed?.baseline?.content, "Keep immutable snapshots.\n");
    assert.equal(changed.current?.content, "Candidate tries to remove immutability.\n");
    assert.equal(packet.documents.find(doc => doc.path.endsWith("proposed.md"))?.state, "added-by-candidate");
    assert.equal(packet.documents.find(doc => doc.path.endsWith("deleted.md"))?.state, "deleted-by-candidate");
    assert.ok(!packet.documents.some(doc => doc.path === "unrelated.md"));
    const official = { path: "../docs/spec.md", content: "Official pinned requirement.\n", sha256: createHash("sha256").update("Official pinned requirement.\n").digest("hex") };
    const withReferences = await judgePacket(repo, base, revision, "app", [], 2, [official]);
    assert.deepEqual(withReferences.referenceDocuments, [official]);
    await assert.rejects(judgePacket(repo, base, revision, "app", [], 2, [{ ...official, content: "tampered" }]), /Fonte oficial divergente/);
    const legacy = await judgePacket(repo, base, revision, "app", [], 1);
    assert.equal(legacy.version, 1); assert.ok(!("documents" in legacy));
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

await test("v2 packet allows code up to 400k plus Markdown/references up to 600k and still blocks overflow", async () => {
  const repo = mkdtempSync(path.join(tmpdir(), "judge-packet-limit-"));
  try {
    mkdirSync(path.join(repo, "app"));
    writeFileSync(path.join(repo, "app/a.ts"), "x".repeat(350000));
    writeFileSync(path.join(repo, "app/docs.md"), "d".repeat(120000));
    await checked(["git", "init", "--quiet"], repo);
    await checked(["git", "add", "."], repo);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@local", "commit", "-qm", "base"], repo);
    const base = await checked(["git", "rev-parse", "HEAD"], repo);
    writeFileSync(path.join(repo, "app/a.ts"), "y".repeat(350000));
    await checked(["git", "add", "."], repo);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@local", "commit", "-qm", "cand"], repo);
    const rev = await checked(["git", "rev-parse", "HEAD"], repo);
    const okRefContent = "r".repeat(50000);
    const okRef = { path: "ref.md", content: okRefContent, sha256: createHash("sha256").update(okRefContent).digest("hex") };
    const packet = await judgePacket(repo, base, rev, "app", [], 2, [okRef]);
    assert.equal(packet.sourceCharacters, 520000);
    const bigRefContent = "r".repeat(140000);
    const bigRef = { path: "big.md", content: bigRefContent, sha256: createHash("sha256").update(bigRefContent).digest("hex") };
    await assert.rejects(judgePacket(repo, base, rev, "app", [], 2, [bigRef]), /excedeu 600 mil caracteres/);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});
