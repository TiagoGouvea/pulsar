import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ExecutionRecorder, executionTail, maskCheckpointText, prepareResumeCheckpoint } from "../src/checkpoint.js";
import { EventStore, atomicJson } from "../src/state/store.js";
import { checked } from "../src/process.js";

await test("execution evidence survives restart, ignores reflection and tolerates a partial tail", () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-journal-"));
  try {
    const file = path.join(root, "execution.jsonl");
    const recorder = new ExecutionRecorder(file);
    recorder.record({ type: "tool_execution_start", toolCallId: "test-1", toolName: "bash", args: { command: "yarn test" } });
    recorder.record({ type: "tool_execution_end", toolCallId: "test-1", toolName: "bash", isError: true, result: { content: [{ type: "text", text: "1 test failed" }] } });
    recorder.record({ type: "tool_execution_start", toolCallId: "test-2", toolName: "bash", args: { command: "yarn build" } });
    recorder.record({ type: "message_end", message: { role: "assistant", stopReason: "error", errorMessage: "Provider unavailable", content: [{ type: "thinking", thinking: "PRIVATE_REASONING_CANARY" }, { type: "text", text: "Preserve average ranks for ties" }] } });
    recorder.freeze();
    recorder.record({ type: "tool_execution_start", toolName: "read", args: { path: "REFLECTION_CANARY" } });
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /REFLECTION_CANARY|PRIVATE_REASONING_CANARY/);
    assert.match(text, /Preserve average ranks for ties/);
    assert.match(text, /Provider unavailable/);
    assert.equal(executionTail(file).events.at(-1)?.stopReason, "error");
    appendFileSync(file, '{"incomplete":');
    const recovered = executionTail(file);
    assert.equal(recovered.events.length, 4);
    assert.equal(recovered.incomplete, true);
    assert.equal(recovered.events[2]?.toolCallId, "test-2");
    assert.match(String(recovered.events[1]?.result), /1 test failed/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

await test("checkpoint masking removes credentials without relying on provider calls", () => {
  const text = maskCheckpointText("token=demo-secret-value Authorization: Bearer abc123 password=hidden-value", { DEMO_API_KEY: "demo-secret-value" });
  assert.doesNotMatch(text, /demo-secret-value|abc123|hidden-value/);
  assert.match(text, /REDACTED/);
});

await test("resume combines current Git state with only its actor's productive evidence", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "unified-resume-"));
  const cwd = path.join(root, "app");
  mkdirSync(cwd);
  const store = new EventStore(path.join(root, "state"));
  try {
    await checked(["git", "init", "--quiet"], cwd);
    writeFileSync(path.join(cwd, "statistics.ts"), "export const answer = 1;\n");
    await checked(["git", "add", "statistics.ts"], cwd);
    await checked(["git", "-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "--quiet", "-m", "baseline"], cwd);
    const base = await checked(["git", "rev-parse", "HEAD"], cwd);
    const options = { store, taskId: "statistics", alias: "coder-a", role: "implementer", cwd, base, candidateDir: path.join(root, "candidate"), criteria: ["Validates sample size"] };
    assert.equal(await prepareResumeCheckpoint(options), undefined);
    store.append("call.started", { callId: "previous", taskId: "statistics", alias: "coder-a", role: "implementer", cwd });
    store.append("call.failed", { callId: "previous", error: "Time limit reached" });
    store.append("reflection.collected", { callId: "previous", text: "REFLECTION_CANARY" });
    const callDir = path.join(store.directory, "calls", "previous");
    atomicJson(path.join(callDir, "result.json"), { text: "Implementing rank ties", usage: { cost: 0.2 }, reflection: "REFLECTION_CANARY" });
    const recorder = new ExecutionRecorder(path.join(callDir, "execution.jsonl"));
    recorder.record({ type: "tool_execution_start", toolName: "bash", toolCallId: "pending", args: { command: "yarn test" } });
    store.append("call.started", { callId: "other", taskId: "statistics", alias: "coder-b", role: "implementer" });
    writeFileSync(path.join(cwd, "statistics.ts"), "export const answer = 2;\n");
    writeFileSync(path.join(cwd, "statistics.test.ts"), "// unfinished test\n");
    const first = await prepareResumeCheckpoint(options);
    assert.ok(first);
    assert.ok(existsSync(first.file));
    assert.match(first.prompt, /answer = 2/);
    assert.match(first.prompt, /statistics.test.ts/);
    assert.match(first.prompt, /Time limit reached/);
    assert.match(first.prompt, /Implementing rank ties/);
    assert.match(first.prompt, /yarn test/);
    assert.match(first.prompt, /requires_verification/);
    assert.doesNotMatch(first.prompt, /REFLECTION_CANARY/);
    const saved = JSON.parse(readFileSync(first.file, "utf8")) as { previousCall: { callId: string }; workspace: { diffSha256: string } };
    assert.equal(saved.previousCall.callId, "previous");
    writeFileSync(path.join(cwd, "statistics.ts"), "export const answer = 3;\n");
    const next = await prepareResumeCheckpoint(options);
    assert.ok(next);
    assert.notEqual(next.file, first.file);
    assert.match(next.prompt, /answer = 3/);
    const updated = JSON.parse(readFileSync(next.file, "utf8")) as { workspace: { diffSha256: string } };
    assert.notEqual(updated.workspace.diffSha256, saved.workspace.diffSha256);
    assert.match(readFileSync(path.join(cwd, "statistics.ts"), "utf8"), /answer = 3/);
    assert.equal(store.events.filter(event => event.type === "resume.checkpoint_prepared").length, 2);
    // Older attempts remain usable even though no productive journal was saved then.
    store.append("call.started", { callId: "legacy", taskId: "statistics", alias: "coder-a", role: "implementer" });
    atomicJson(path.join(store.directory, "calls", "legacy", "result.json"), { text: "", usage: { cost: 0.1 } });
    const legacy = await prepareResumeCheckpoint(options);
    assert.ok(legacy);
    assert.match(legacy.prompt, /interrupted_without_completion/);
    assert.match(legacy.prompt, /"available": false/);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});
