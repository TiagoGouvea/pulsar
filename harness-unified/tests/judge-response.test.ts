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

await test("trailing commas preserve both verdicts, Unicode and literal punctuation inside evidence", () => {
  const finding = { criterion: "Snapshot", severity: "major", evidence: '🧪 Keep ,} and ,] and escaped quote " verbatim.', description: "Validation remains incomplete." };
  const expected = { judge: "judge-1", candidates: ["A", "B"].map(id => ({ id, eligible: true, findings: [finding] })), preference: "B", reason: "Prefer B; findings remain blocking." };
  const raw = JSON.stringify(expected).replaceAll('}]},{"id"', '}],},{"id"').replace('}]}],"preference"', '}],},],"preference"');
  assert.throws(() => JSON.parse(raw));
  const parsed = parseJudgeResponse(raw);
  assert.deepEqual(parsed.assessment, expected);
  assert.equal(parsed.repair?.kind, "json-llm-repair");
  assert.equal(typeof parsed.repair.libraryVersion, "string");
});

await test("trailing-comma recovery cannot invent values, fill holes or combine ambiguous repairs", () => {
  for (const raw of [
    valid.replace('"findings":[', '"findings":[,'),
    valid.replace('"preference":null', '"preference":'),
    valid.replace('"candidates":[', '"candidates":[,'),
    valid.replace('"candidates":[', '"candidates":[null,'),
    valid.replace('"preference":null,', ''),
    '{"judge":"j","candidates":[,],"preference":null,"reason":"Incomplete"}',
    '{"judge":"j","candidates":[],"preference":null,"reason":,}',
    malformed + ",",
  ]) assert.throws(() => parseJudgeResponse(raw));
});

await test("a complete verdict flagged after the cost limit is recovered offline without hiding its failed call", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "judge-cost-limit-"));
  const store = new EventStore(dir);
  try {
    store.append("call.started", { callId: "overrun", taskId: "task", alias: "judge-b", role: "judge", cwd: "/workspace", modelId: "model", adapter: "pi" });
    store.append("call.limit_reached", { callId: "overrun", reason: "cost", estimatedCostUsd: 0.1193 });
    store.append("call.failed", { callId: "overrun", taskId: "task", alias: "judge-b", error: "cost" });
    atomicJson(path.join(dir, "calls/overrun/request.json"), { prompt: "exact prompt" });
    const resultFile = path.join(dir, "calls/overrun/result.json");
    const options = { store, cacheFile: path.join(dir, "response.json"), taskId: "task", alias: "judge-b", cwd: "/workspace", modelId: "model", adapter: "pi", prompt: "exact prompt", allowInvoke: false, invoke: () => Promise.reject(new Error("must never invoke")) };
    for (const completion of [{ text: valid, stopReason: "error", usable: false }, { text: "other text", stopReason: "stop", usable: true }]) {
      atomicJson(resultFile, { text: valid, completion });
      await assert.rejects(judgeResponse(options), /Nenhum modelo foi chamado/);
    }
    atomicJson(resultFile, { text: valid, completion: { text: valid, stopReason: "stop", usable: true } });
    await assert.rejects(judgeResponse({ ...options, prompt: "different" }), /Nenhum modelo foi chamado/);
    const response = await judgeResponse(options);
    assert.deepEqual(parseJudgeResponse(response.text).assessment, verdict);
    assert.equal(response.callId, "overrun");
    assert.equal(store.events.filter(event => event.type === "call.failed").length, 1);
    assert.equal(store.events.filter(event => event.type === "call.completed" || event.type === "budget.settled" || event.type === "budget.reserved").length, 0);
    assert.equal(store.events.at(-1)?.payload.source, "completed-verdict-after-cost-limit");
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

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

await test("single-candidate nested comparison fields are relocated verbatim without erasing rejection findings", () => {
  const findings = [{ criterion: "Rules", severity: "blocker", evidence: "rules.test.ts", description: "Unproven boundary" }];
  const source = { judge: "judge-1", candidates: [{ id: "A", eligible: true, findings, preference: null, reason: "Review contains blocking findings." }] };
  const raw = JSON.stringify(source);
  const parsed = parseJudgeResponse(raw);
  assert.equal(parsed.repair?.kind, "relocate-single-candidate-comparison-fields");
  assert.equal(parsed.assessment.preference, null);
  assert.equal(parsed.assessment.reason, source.candidates[0]?.reason);
  const candidate = parsed.assessment.candidates[0];
  assert.ok(candidate);
  assert.deepEqual(candidate.findings, findings);
  assert.equal(candidate.eligible, true);
  assert.deepEqual(JSON.parse(raw), source);
});

await test("missing comparison fields cannot be defaulted, guessed or reconciled across conflicting candidates", () => {
  const candidate = { id: "A", eligible: true, findings: [], preference: null, reason: "Reason provided by the model." };
  for (const raw of [
    { judge: "j", candidates: [{ id: "A", eligible: true, findings: [] }] },
    { judge: "j", candidates: [{ ...candidate, reason: "" }] },
    { judge: "j", candidates: [{ ...candidate, preference: "unknown" }] },
    { judge: "j", candidates: [{ ...candidate, findings: [{ severity: "major" }] }] },
    { judge: "j", candidates: [candidate, { ...candidate, id: "B", preference: "B" }] },
    { judge: "j", candidates: [candidate], preference: "A" },
  ]) assert.throws(() => parseJudgeResponse(JSON.stringify(raw)), /fora do formato esperado/);
});

await test("unanimous nested comparison fields preserve every reason, ADR row and blocking finding", async () => {
  const { consolidate } = await import("../src/comparison.js");
  const source = { judge: "j", candidates: ["A", "B"].map(id => ({ id, eligible: true, findings: id === "A" ? [{ criterion: "APP-003", severity: "major", evidence: "useLikes.ts", description: "Sem achado bloqueante (model contradiction)." }] : [], adrCompliance: [{ adrId: "APP-003", status: "compliant", evidence: "repository.ts", reason: "Server confirmation." }], preference: null, reason: `Candidate ${id}: literal reason 🧪.` })) };
  const raw = JSON.stringify(source);
  const observed: unknown[] = [];
  const parsed = parseJudgeResponse(raw, { observeRepair: diagnostic => observed.push(diagnostic) });
  assert.equal(parsed.repair?.kind, "relocate-unanimous-candidate-comparison-fields");
  assert.equal(parsed.assessment.preference, null);
  assert.equal(parsed.assessment.reason, source.candidates.map(entry => `${entry.id}: ${entry.reason}`).join("\n\n"));
  for (const [index, entry] of parsed.assessment.candidates.entries()) {
    assert.deepEqual(entry.findings, source.candidates[index]?.findings);
    assert.deepEqual(entry.adrCompliance, source.candidates[index]?.adrCompliance);
  }
  assert.deepEqual(JSON.parse(raw), source);
  assert.equal(observed.length, 1, "the library is always tried and diagnosed first");
  assert.deepEqual(consolidate(["A", "B"], [parsed.assessment, { ...parsed.assessment, judge: "other" }]).eligible, ["B"]);
  const withWinner = { ...source, candidates: source.candidates.map(entry => ({ ...entry, preference: "B" })) };
  assert.equal(parseJudgeResponse(JSON.stringify(withWinner)).assessment.preference, "B");
  for (const candidates of [
    [source.candidates[0], { ...source.candidates[1], preference: "B" }],
    [source.candidates[0], { ...source.candidates[1], preference: undefined }],
    [source.candidates[0], { ...source.candidates[1], reason: "" }],
    [source.candidates[0], { ...source.candidates[1], id: "A" }],
    source.candidates.map(entry => ({ ...entry, preference: "unknown" })),
  ]) assert.throws(() => parseJudgeResponse(JSON.stringify({ ...source, candidates })));
  assert.throws(() => parseJudgeResponse(JSON.stringify({ ...source, reason: "Conflicting root placement" })));
});

await test("nested formatting recovery replays raw cache offline and never fabricates an approval", async () => {
  const { consolidate } = await import("../src/comparison.js");
  const dir = mkdtempSync(path.join(tmpdir(), "judge-nested-fields-"));
  const store = new EventStore(dir);
  try {
    const raw = JSON.stringify({ judge: "j1", candidates: [{ id: "A", eligible: true, findings: [{ criterion: "1", severity: "major", evidence: "model.ts", description: "Guard mismatch" }], preference: null, reason: "Pending validation" }] });
    let calls = 0;
    const options = { store, cacheFile: path.join(dir, "response.json"), taskId: "task", alias: "judge-a", cwd: "/workspace", modelId: "model", adapter: "pi", prompt: "unchanged prompt", allowInvoke: true, invoke: () => { calls++; return Promise.resolve({ callId: "call", text: raw }); } };
    await judgeResponse(options);
    const recovered = await judgeResponse({ ...options, allowInvoke: false, invoke: () => Promise.reject(new Error("must not invoke")) });
    const parsed = parseJudgeResponse(recovered.text);
    const comparison = consolidate(["A"], [parsed.assessment, { ...parsed.assessment, judge: "j2" }]);
    assert.deepEqual(comparison.eligible, []);
    assert.equal(calls, 1);
    assert.equal((JSON.parse(readFileSync(options.cacheFile, "utf8")) as { text: string }).text, raw);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});

await test("syntax repair and nested comparison relocation compose only with all literals preserved", () => {
  for (const count of [1, 2, 3]) {
    const candidates = ["A", "B", "C"].slice(0, count).map(id => ({ id, eligible: true, findings: [{ criterion: "APP-003", severity: "major", evidence: 'Keep ,} and ,] and "quoted" 🧪.', description: "Do not drop this rejection." }], preference: null, reason: `Explicit reason ${id}.` }));
    const raw = JSON.stringify({ judge: "j", candidates }).replace(/}$/, ",}");
    assert.throws(() => JSON.parse(raw));
    const diagnostics: { libraryStatus: string; harnessStatus: string }[] = [];
    const parsed = parseJudgeResponse(raw, { observeRepair: diagnostic => diagnostics.push(diagnostic) });
    assert.equal(parsed.assessment.preference, null);
    assert.ok(parsed.repair?.libraryVersion);
    for (const [index, candidate] of parsed.assessment.candidates.entries()) assert.deepEqual(candidate.findings, candidates[index]?.findings);
    for (const candidate of candidates) assert.ok(parsed.assessment.reason.includes(candidate.reason));
    assert.deepEqual(diagnostics.map(({ libraryStatus, harnessStatus }) => ({ libraryStatus, harnessStatus })), [{ libraryStatus: "schema_invalid", harnessStatus: "resolved" }]);
    const hole = raw.replace('"findings":[', '"findings":[,');
    assert.throws(() => parseJudgeResponse(hole));
    const missingPreference = raw.replace('"preference":null,', '');
    assert.throws(() => parseJudgeResponse(missingPreference));
    const conflicting = raw.replace('"preference":null', '"preference":"unknown"');
    assert.throws(() => parseJudgeResponse(conflicting));
  }
});

await test("an ADR status outside the contract becomes insufficient evidence without inventing compliance or violation", () => {
  const row = { adrId: "APP-004", status: "concern", evidence: "history.ts", reason: "Attention point, not a write violation." };
  const raw = JSON.stringify({ judge: "judge-1", candidates: [{ id: "B", eligible: true, findings: [], adrCompliance: [row, { adrId: "APP-001", status: "compliant", evidence: "model.ts", reason: "ok" }] }], preference: null, reason: "Compared." });
  const parsed = parseJudgeResponse(raw);
  const rows = parsed.assessment.candidates[0]?.adrCompliance ?? [];
  const [first, second] = rows;
  assert.ok(first && second);
  assert.equal(first.status, "insufficient_evidence");
  assert.equal(first.evidence, "history.ts");
  assert.match(first.reason, /concern.*Attention point, not a write violation\./);
  assert.equal(second.status, "compliant");
  const repair = parsed.repair;
  assert.ok(repair);
  assert.equal(repair.kind, "unknown-adr-status-as-insufficient-evidence");
  assert.deepEqual(repair.movedFields, ['candidates[0].adrCompliance[0].status "concern" -> insufficient_evidence']);
});
