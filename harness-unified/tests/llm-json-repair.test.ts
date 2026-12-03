import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseJudgeResponse } from "../src/judge-response.js";
import { jsonRepairVersion, recordJsonRepairCase, type JsonRepairDiagnostic } from "../src/llm-json-repair.js";
import { EventStore } from "../src/state/store.js";

const context = { taskId: "task", alias: "judge-a", modelId: "model", callId: "call", role: "judge" };
const verdict = { judge: "j", candidates: [{ id: "A", eligible: true, findings: [{ criterion: "Snapshot", severity: "major", evidence: "snapshot.ts", description: "Validation incomplete." }] }], preference: null, reason: "Review the findings." };

await test("the library repairs the observed trailing-comma defect without erasing a rejection", () => {
  const events: JsonRepairDiagnostic[] = [];
  const raw = JSON.stringify(verdict).replace(']}],"preference"', '],}],"preference"');
  const result = parseJudgeResponse(raw, { observeRepair: event => events.push(event) });
  assert.deepEqual(result.assessment, verdict);
  assert.equal(result.repair?.kind, "json-llm-repair");
  assert.equal(events.length, 1);
  assert.equal(events[0]?.libraryStatus, "resolved");
  assert.equal(events[0].version, jsonRepairVersion);
  assert.deepEqual(events[0].parserOutput, verdict);
});

await test("syntax failure, contract failure and conservative fallback are independently observable", () => {
  const events: JsonRepairDiagnostic[] = [];
  const observeRepair = (event: JsonRepairDiagnostic) => events.push(event);
  assert.throws(() => parseJudgeResponse("", { observeRepair }));
  assert.equal(events.at(-1)?.libraryStatus, "parse_failed");
  assert.equal(events.at(-1)?.harnessStatus, "blocked");
  assert.ok(events.at(-1)?.parserError);
  assert.throws(() => parseJudgeResponse('{"judge":"j"}', { observeRepair }));
  assert.equal(events.at(-1)?.libraryStatus, "schema_invalid");
  assert.ok(events.at(-1)?.contractIssues?.some(issue => issue.startsWith("candidates:")));
  const raw = JSON.stringify({ judge: "j", candidates: [{ ...verdict.candidates[0], preference: verdict.preference, reason: verdict.reason }] });
  const result = parseJudgeResponse(raw, { observeRepair });
  assert.deepEqual(result.assessment, verdict);
  assert.equal(events.at(-1)?.libraryStatus, "schema_invalid");
  assert.equal(events.at(-1)?.harnessStatus, "resolved");
  assert.equal(events.at(-1)?.fallbackKind, "relocate-single-candidate-comparison-fields");
});

await test("library output that changes evidence is blocked and retained for the maintainer", () => {
  const events: JsonRepairDiagnostic[] = [];
  const expected = { ...verdict, reason: "Keep : tru, verbatim." };
  const raw = JSON.stringify(expected).slice(0, -1) + ",}";
  assert.throws(() => parseJudgeResponse(raw, { observeRepair: event => events.push(event) }));
  assert.equal(events[0]?.libraryStatus, "unsafe");
  assert.equal(events[0].harnessStatus, "blocked");
  assert.equal(events[0].originalText, raw);
  assert.ok(events[0].parserOutput);
  assert.ok(events[0].parserError);
  assert.notEqual((events[0].parserOutput as { reason?: string }).reason, expected.reason);
});

await test("a valid response never invokes repair or emits a repair case", () => {
  parseJudgeResponse(JSON.stringify(verdict), { observeRepair: () => assert.fail("unexpected repair") });
});

await test("private unresolved cases survive offline replay with context, full input/output and no duplicate entries", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "llm-json-cases-"));
  const store = new EventStore(directory);
  try {
    const observeRepair = (event: JsonRepairDiagnostic) => { recordJsonRepairCase(store, context, event); };
    const raw = '{"judge":"j"}';
    for (let repeat = 0; repeat < 2; repeat++) assert.throws(() => parseJudgeResponse(raw, { observeRepair }));
    const cases = readdirSync(path.join(directory, "json-repair/cases"));
    assert.equal(cases.length, 1);
    const file = path.join(directory, "json-repair/cases", cases[0] ?? "missing");
    const saved = JSON.parse(readFileSync(file, "utf8")) as JsonRepairDiagnostic & typeof context & { originalSha256: string };
    assert.equal(saved.originalText, raw);
    assert.deepEqual(saved.parserOutput, { judge: "j" });
    assert.equal(saved.modelId, context.modelId);
    assert.equal(saved.callId, context.callId);
    assert.equal(saved.version, jsonRepairVersion);
    assert.ok(saved.contractIssues?.length);
    assert.match(saved.originalSha256, /^[a-f0-9]{64}$/);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    const index = JSON.parse(readFileSync(path.join(directory, "json-repair/unresolved.json"), "utf8")) as { cases: { callId: string }[] };
    assert.equal(index.cases.length, 1);
    assert.equal(index.cases[0]?.callId, context.callId);
    assert.equal(store.events.filter(event => event.type === "llm_json.repair_unresolved").length, 1);
    assert.equal(store.events.filter(event => event.type === "call.started" || event.type === "budget.reserved").length, 0);
    rmSync(path.join(directory, "json-repair/unresolved.json"));
    assert.throws(() => parseJudgeResponse(raw, { observeRepair }));
    assert.equal(readFileSync(path.join(directory, "json-repair/unresolved.json"), "utf8"), JSON.stringify(index, null, 2) + "\n");
  } finally { store.close(); rmSync(directory, { recursive: true, force: true }); }
});
