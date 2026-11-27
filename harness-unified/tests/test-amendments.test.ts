import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { approvedTestBaseline } from "../src/test-amendments.js";
import { testEvidence, weakenedTests } from "../src/test-protection.js";

await test("operator review is scoped to baseline, task, candidate and exact test bytes; later edits block again", () => {
  const root = mkdtempSync(path.join(tmpdir(), "test-amendments-"));
  try {
    const hash = (value: string) => createHash("sha256").update(value).digest("hex");
    const before = { "copy.test.ts": testEvidence("expect(headline).toBe('old copy')") };
    const source = "expect(headline).toBe('simple copy'); expect(detail).toBe('exact numbers')";
    const after = { "copy.test.ts": testEvidence(source) };
    const file = path.join(root, "review.json");
    writeFileSync(path.join(root, "copy.test.ts"), source);
    writeFileSync(file, JSON.stringify({ actor: "human", revision: "a".repeat(40), taskId: "feature", candidateId: "B", baselineSha256: hash(JSON.stringify(before)), files: { "copy.test.ts": hash(source) } }));
    assert.equal(weakenedTests(approvedTestBaseline(before, after, root, file, "feature", "B"), after).length, 0);
    assert.ok(weakenedTests(approvedTestBaseline(before, after, root, file, "feature", "A"), after).length);
    const changed = "expect(headline).toBeTruthy()";
    writeFileSync(path.join(root, "copy.test.ts"), changed);
    const edited = { "copy.test.ts": testEvidence(changed) };
    assert.ok(weakenedTests(approvedTestBaseline(before, edited, root, file, "feature", "B"), edited).length);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
