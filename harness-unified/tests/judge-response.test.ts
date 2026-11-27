import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { judgeResponse, parseJudgeResponse } from "../src/judge-response.js";
import { atomicJson, EventStore } from "../src/state/store.js";

const verdict = { judge: "judge-2", candidates: [{ id: "B", eligible: true, findings: [{ criterion: "Text", severity: "minor", evidence: "describe.ts", description: 'Keep every word, including \\"preference\\" and quotes.' }] }], preference: null, reason: "Eligible with a minor issue." };
const valid = JSON.stringify(verdict);
const malformed = valid.replace(']}],"preference"', '],"preference"');

await test("missing candidate closures are repaired without changing verdicts or findings", () => {
  const parsed = parseJudgeResponse(malformed);
  assert.deepEqual(parsed.assessment, verdict);
  assert.equal(parsed.repair?.inserted, "}]");
  assert.equal(parseJudgeResponse(`\u0060\u0060\u0060json\n${valid}\n\u0060\u0060\u0060`).repair, null);
  assert.throws(() => parseJudgeResponse(valid.slice(0, 100)), /não pôde ser recuperado/);
  assert.throws(() => parseJudgeResponse('{"judge":"j","candidates":[],"preference":null}'));
});

await test("raw malformed responses survive parsing failures and can be replayed without another paid call", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "judge-response-"));
  const store = new EventStore(dir);
  try {
    let calls = 0;
    const options = { store, cacheFile: path.join(dir, "response.json"), taskId: "task", alias: "judge-b", cwd: "/workspace", modelId: "model", adapter: "pi", prompt: "exact prompt", allowInvoke: true, invoke: () => { calls += 1; return Promise.resolve({ callId: "call", text: malformed }); } };
    const saved = await judgeResponse(options);
    assert.throws(() => JSON.parse(saved.text));
    const recovered = await judgeResponse({ ...options, allowInvoke: false });
    assert.deepEqual(parseJudgeResponse(recovered.text).assessment, verdict);
    assert.equal(calls, 1);
    assert.equal((JSON.parse(readFileSync(options.cacheFile, "utf8")) as { text: string }).text, malformed);
    await assert.rejects(judgeResponse({ ...options, prompt: "different", allowInvoke: false }), /divergiu/);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

await test("legacy completed calls are recovered only for an identical request, model and actor", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "judge-legacy-"));
  const store = new EventStore(dir);
  try {
    store.append("call.started", { callId: "legacy", taskId: "task", alias: "judge-b", role: "judge", cwd: "/workspace", modelId: "model", adapter: "pi" });
    store.append("call.completed", { callId: "legacy", taskId: "task", alias: "judge-b" });
    atomicJson(path.join(dir, "calls/legacy/request.json"), { prompt: "exact prompt" });
    atomicJson(path.join(dir, "calls/legacy/result.json"), { text: malformed });
    const options = { store, cacheFile: path.join(dir, "response.json"), taskId: "task", alias: "judge-b", cwd: "/workspace", modelId: "model", adapter: "pi", prompt: "exact prompt", allowInvoke: false, invoke: () => Promise.reject(new Error("must never invoke")) };
    await assert.rejects(judgeResponse({ ...options, modelId: "other" }), /Nenhum modelo foi chamado/);
    const recovered = await judgeResponse(options);
    assert.equal(recovered.callId, "legacy");
    assert.deepEqual(parseJudgeResponse(recovered.text).assessment, verdict);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

await test("truncated root reason may preserve a complete rejection but can never recover approval", () => {
  const rejected = { ...verdict, candidates: [{ ...verdict.candidates[0], id: "B", eligible: true, findings: [{ criterion: "11", severity: "major", evidence: "tests/e2e", description: "Missing E2E coverage" }] }] };
  const partial = JSON.stringify(rejected).slice(0, -3);
  const parsed = parseJudgeResponse(partial, { allowTruncatedRejection: true });
  assert.equal(parsed.repair?.kind, "close-truncated-root-reason-rejection-only");
  assert.deepEqual(parsed.assessment.candidates, rejected.candidates);
  assert.throws(() => parseJudgeResponse(JSON.stringify(verdict).slice(0, -3), { allowTruncatedRejection: true }));
  assert.throws(() => parseJudgeResponse(partial));
});

await test("a changed reasoning policy permits retry without repeating identical truncated failures", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "judge-policy-"));
  const store = new EventStore(dir);
  try {
    store.append("call.started", { callId: "failed", taskId: "task", alias: "judge-b", role: "judge", cwd: "/workspace", modelId: "model", adapter: "pi" });
    store.append("worker.provider_policy", { callId: "failed", thinkingLevel: "low" });
    store.append("call.failed", { callId: "failed", taskId: "task", alias: "judge-b" });
    atomicJson(path.join(dir, "calls/failed/request.json"), { prompt: "exact prompt" });
    atomicJson(path.join(dir, "calls/failed/result.json"), { text: "", completion: { stopReason: "length" } });
    let calls = 0;
    const options = { store, cacheFile: path.join(dir, "response.json"), taskId: "task", alias: "judge-b", cwd: "/workspace", modelId: "model", adapter: "pi", prompt: "exact prompt", allowInvoke: true, invoke: () => { calls += 1; return Promise.resolve({ callId: "new", text: valid }); } };
    await assert.rejects(judgeResponse({ ...options, expectedThinkingLevel: "low" }), /truncado/);
    assert.equal(calls, 0);
    await assert.rejects(judgeResponse({ ...options, expectedThinkingLevel: "off", allowInvoke: false }), /Nenhum modelo foi chamado/);
    assert.equal(calls, 0);
    const response = await judgeResponse({ ...options, expectedThinkingLevel: "off" });
    assert.equal(response.text, valid);
    assert.equal(calls, 1);
    await judgeResponse({ ...options, expectedThinkingLevel: "low" });
    assert.equal(calls, 1, "a valid cached response survives policy changes");
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
