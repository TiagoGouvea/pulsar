import { test } from "node:test";
import assert from "node:assert/strict";
import { stripVTControlCharacters } from "node:util";
import { actorLabel, elapsedLabel, eventMarker, startLiveProgress, startTerminalRun, terminalLog } from "../src/terminal.js";
import { processCommand } from "../src/process.js";

await test("progress separates markers from logs and stays silent between events", context => {
  const start = Date.parse("2026-11-18T23:03:40Z");
  context.mock.timers.enable({ apis: ["Date", "setInterval"], now: start + 87_000 });
  const chunks: string[] = [];
  const output = context.mock.method(process.stdout, "write", (chunk: string | Uint8Array) => {
    chunks.push(String(chunk));
    return true;
  });
  let rendered = "";
  try {
    // The persisted origin predates this process, as on resume.
    startTerminalRun(new Date(start).toISOString());
    const progress = startLiveProgress();
    progress.event({ type: "turn_start" });
    progress.event({ type: "tool_execution_start" });
    progress.event({ type: "tool_execution_end", isError: true });
    terminalLog("reflexão");
    const beforeIdle = chunks.length;
    context.mock.timers.tick(60_000);
    assert.equal(chunks.length, beforeIdle);
    assert.deepEqual(progress.finish(), { turns: 1, tools: 1, errors: 1 });
    const length = chunks.length;
    context.mock.timers.tick(30_000);
    progress.event({ type: "tool_execution_start" });
    assert.equal(chunks.length, length);
    assert.deepEqual(progress.finish(), { turns: 1, tools: 1, errors: 1 });
    rendered = chunks.join("");
  } finally {
    output.mock.restore();
    context.mock.timers.reset();
    startTerminalRun();
  }
  const plain = stripVTControlCharacters(rendered);
  assert.match(plain, /·T!\n\[20:05:07 - 1m27s\] reflexão/);
  assert.doesNotMatch(plain, /ferramentas|sem evento/);
});

await test("actor names include the actual model for each role", () => {
  for (const role of ["implementer", "judge", "reflexão de implementer"]) {
    assert.equal(actorLabel("statistics", role, "qwen/qwen3-coder-next", "coder-a"), `statistics · ${role} · qwen/qwen3-coder-next (coder-a)`);
  }
});

await test("duration and agent events distinguish failures from completions", () => {
  assert.equal(elapsedLabel(0), "0s");
  assert.equal(elapsedLabel(-1000), "0s");
  assert.equal(elapsedLabel(3_661_000), "1h1m1s");
  assert.equal(eventMarker({ type: "agent_end", aborted: true }), "×");
  assert.equal(eventMarker({ type: "tool_execution_end", isError: false }), "✓");
  assert.equal(eventMarker({ type: "auto_retry_start" }), "!");
  assert.equal(eventMarker({ type: "message_update" }), undefined);
  assert.equal(eventMarker({ type: "item.completed", item: { type: "command_execution", exit_code: 1 } }), "!");
  assert.equal(eventMarker({ type: "item.completed", item: { type: "command_execution", exit_code: 0 } }), "✓");
});

await test("process output is delivered live while the full transcript is retained", async () => {
  const chunks: string[] = [];
  const result = await processCommand([process.execPath, "-e", 'process.stdout.write("first\\n"); process.stdin.once("data", () => process.stdout.write("second\\n"));'], process.cwd(), "continue", 10_000, process.env, chunk => { chunks.push(chunk); });
  assert.equal(result.code, 0);
  assert.equal(chunks.join(""), "first\nsecond\n");
  assert.equal(result.stdout, chunks.join(""));
});
