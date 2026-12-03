import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { acceptedApplicationAdrs, adrContextHash, verifyAdrContext, enforceAdrAssessment, writeAdrAssessment } from "../src/adrs.js";
import { configSchema } from "../src/config/schema.js";
import type { Assessment } from "../src/comparison.js";

await test("accepted ADRs pin content, reject tampering, measure violations and never invent compliance", () => {
  const root = mkdtempSync(path.join(tmpdir(), "adrs-"));
  try {
    mkdirSync(path.join(root, "standards"));
    const metadata = { id: "APP-001", status: "accepted", scope: "application", acceptedAt: "2026-11-29", evidencePaths: ["model.ts"] };
    writeFileSync(path.join(root, "standards/APP-001.md"), "<!-- ADR " + JSON.stringify(metadata) + " -->\n# Keep immutable data.\n");
    const config = configSchema.parse({ schemaVersion: 1, project: { id: "test", workspace: "app" }, models: {}, roles: {}, budget: { limitMicros: "1000000" }, adrs: { applicationDirectory: "standards" } });
    const adrs = acceptedApplicationAdrs(root, config); assert.equal(adrs.length, 1);
    const hash = adrContextHash(adrs); assert.deepEqual(verifyAdrContext(adrs, hash), adrs);
    assert.equal(JSON.stringify(verifyAdrContext(JSON.parse(JSON.stringify(adrs)), hash)), JSON.stringify(adrs), "resuming must preserve exact serialized ADR evidence, not just semantic equality");
    assert.throws(() => verifyAdrContext([{ ...adrs[0], content: "edited" }], hash), /divergente/);
    const original: Assessment = { judge: "j1", candidates: [{ id: "A", eligible: true, findings: [], adrCompliance: [{ adrId: "APP-001", status: "violated", evidence: "model.ts:7 updates the snapshot", reason: "History is rewritten." }] }, { id: "B", eligible: true, findings: [] }], preference: "A", reason: "Original" };
    const assessed = enforceAdrAssessment(original, adrs, [{ id: "A", gatesPassed: true }, { id: "B", gatesPassed: true }]);
    assert.ok(assessed.candidates[0]); assert.ok(assessed.candidates[1]); assert.ok(original.candidates[0]);
    assert.equal(assessed.candidates[0].eligible, false); assert.equal(assessed.candidates[0].findings[0]?.severity, "major");
    assert.equal(assessed.candidates[1].adrCompliance?.[0]?.status, "insufficient_evidence");
    assert.equal(assessed.candidates[1].eligible, true); assert.equal(assessed.candidates[1].findings.length, 0);
    assert.equal(original.candidates[0].eligible, true); assert.equal(original.candidates[0].findings.length, 0);
    assert.deepEqual(enforceAdrAssessment(assessed, adrs, [{ id: "A", gatesPassed: true }, { id: "B", gatesPassed: true }]), assessed);
    const dir = path.join(root, "run");
    const candidates = [{ id: "A", revision: "a", gatesPassed: true }, { id: "B", revision: "b", gatesPassed: true }];
    writeAdrAssessment(root, dir, "task", hash, adrs, [assessed], candidates);
    const file = path.join(root, "aderencia-adrs-task.md");
    writeFileSync(file, readFileSync(file, "utf8") + "\nHuman: investigate the missing evidence.\n");
    writeAdrAssessment(root, dir, "task", hash, adrs, [assessed], candidates);
    assert.match(readFileSync(file, "utf8"), /Violado/); assert.match(readFileSync(file, "utf8"), /Evidência insuficiente/);
    assert.match(readFileSync(file, "utf8"), /Human: investigate/);
    assert.deepEqual(enforceAdrAssessment(original, [], candidates), original);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
