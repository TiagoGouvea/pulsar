import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checked } from "../src/process.js";
import { integrateCandidate } from "../src/integration.js";

await test("integration includes initial implementation plus repairs and preserves unrelated staged changes", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-integrate-"));
  try {
    await checked(["git", "init", "--quiet"], root);
    await checked(["git", "config", "user.name", "Test"], root);
    await checked(["git", "config", "user.email", "test@localhost"], root);
    mkdirSync(path.join(root, "app"));
    writeFileSync(path.join(root, "app", "model.ts"), "export const value = 0;\n\n");
    await checked(["git", "add", "."], root);
    await checked(["git", "commit", "--quiet", "-m", "base"], root);
    const base = await checked(["git", "rev-parse", "HEAD"], root);
    writeFileSync(path.join(root, "app", "feature.ts"), "export const feature = true;\n");
    await checked(["git", "add", "."], root);
    await checked(["git", "commit", "--quiet", "-m", "initial"], root);
    writeFileSync(path.join(root, "app", "model.ts"), "export const value = 2;\n\n");
    await checked(["git", "add", "."], root);
    await checked(["git", "commit", "--quiet", "-m", "repair"], root);
    const candidate = await checked(["git", "rev-parse", "HEAD"], root);
    await checked(["git", "checkout", "--detach", base], root);
    writeFileSync(path.join(root, "harness.md"), "Harness fixes\n");
    await checked(["git", "add", "harness.md"], root);
    await checked(["git", "commit", "--quiet", "-m", "harness"], root);
    writeFileSync(path.join(root, "unrelated.txt"), "Keep staged\n");
    await checked(["git", "add", "unrelated.txt"], root);
    await integrateCandidate(root, base, candidate, "app");
    assert.equal(readFileSync(path.join(root, "app", "model.ts"), "utf8"), "export const value = 2;\n\n");
    assert.match(readFileSync(path.join(root, "app", "feature.ts"), "utf8"), /feature = true/);
    assert.equal(await checked(["git", "diff", "--cached", "--name-only"], root), "unrelated.txt");
    assert.match(readFileSync(path.join(root, "harness.md"), "utf8"), /Harness fixes/);
    await assert.rejects(integrateCandidate(root, base, await checked(["git", "rev-parse", "HEAD"], root), "app"), /fora da aplicação/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
