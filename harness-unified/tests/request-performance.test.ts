import { test } from "node:test";
import { normalizeContext } from "@earendil-works/pi-ai";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { RequestPerformance, type RequestMeasurement } from "../src/request-performance.js";
import { RequestUsageRecorder } from "../src/request-usage.js";
import { ExecutionTiming } from "../src/execution-timing.js";
import { EventStore } from "../src/state/store.js";

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "harness-performance-"));
  const store = new EventStore(root);
  let now = 0;
  const context = { callId: "call", taskId: "storage", alias: "coder", role: "implementer", provider: "openrouter", modelId: "vendor/model" };
  const recorder = new RequestPerformance(store, root, context, () => now);
  return { root, store, recorder, context, setTime: (value: number) => { now = value; }, clock: () => now,
    dispose: () => { store.close(); rmSync(root, { recursive: true, force: true }); },
    results: () => (JSON.parse(readFileSync(path.join(root, "performance.json"), "utf8")) as { requests: RequestMeasurement[]; byPhase: Record<string, { measuredResponses: number; effectiveOutputTokensPerSecond: number }> }),
  };
}
const delta = (type: string, content: string) => ({ type: "message_update", assistantMessageEvent: { type, delta: content } });
const end = (stopReason = "stop", output = 100) => ({ type: "message_end", message: { role: "assistant", responseId: "response", content: "SECRET_OUTPUT", stopReason, usage: { input: 10, output, reasoning: 25, cacheRead: 5, cost: { total: .01 } } } });

await test("a generation header is correlated independently of native message IDs without dumping other headers", async () => {
  const f = fixture();
  try {
    f.recorder.start("primary");
    const hooks = f.recorder.instrument({ fetch: () => Promise.resolve(new Response("unused", { headers: { "x-generation-id": "gen-billing", "set-cookie": "SECRET_COOKIE" } })) }, "openai-completions");
    await hooks.fetch?.("https://example.invalid");
    const correlation = f.recorder.event(end());
    assert.equal(correlation?.generationId, "gen-billing");
    const recorder = new RequestUsageRecorder(f.store, f.root, f.context);
    recorder.event(end(), "primary", correlation);
    assert.equal(f.store.events.at(-1)?.payload.generationId, "gen-billing");
    assert.doesNotMatch(readFileSync(path.join(f.root, "events.jsonl"), "utf8"), /SECRET_COOKIE/);
  } finally { f.dispose(); }
});

await test("headers/start/empty chunks are not TTFT; split content timings join usage and retain null counters", async () => {
  const f = fixture();
  try {
    const usage = new RequestUsageRecorder(f.store, f.root, f.context);
    const timing = new ExecutionTiming(10000, false, f.clock);
    const correlation = f.recorder.start("primary"); timing.startRequest(correlation.requestId);
    const hooks = f.recorder.instrument({ fetch: (() => { f.setTime(40); return Promise.resolve(new Response("", { status: 200 })); }) as typeof fetch }, "openai-responses");
    await hooks.fetch?.("https://example.invalid", { headers: { authorization: "SECRET_KEY" }, body: "SECRET_PROMPT" });
    f.setTime(50); f.recorder.event({ type: "message_start", message: { role: "assistant" } });
    f.recorder.event(delta("text_delta", ""));
    f.setTime(100); f.recorder.event(delta("thinking_delta", "SECRET_THINKING"));
    f.setTime(250); f.recorder.event(delta("toolcall_delta", "SECRET_ARGS"));
    f.setTime(400); f.recorder.event(delta("text_delta", "SECRET_TEXT"));
    f.setTime(1000); const event = end(); const linked = f.recorder.event(event); usage.event(event, "primary", linked); timing.event(event);
    f.recorder.event(event); f.recorder.finish();
    const report = f.results(); const row = report.requests[0]; assert.ok(row);
    assert.equal(report.requests.length, 1); assert.equal(row.firstHeadersMs, 40);
    assert.equal(row.firstContentMs, 100); assert.equal(row.firstThinkingMs, 100);
    assert.equal(row.firstToolArgumentsMs, 250); assert.equal(row.firstTextMs, 400);
    assert.equal(row.maximumContentGapMs, 150); assert.equal(row.completionAfterLastContentMs, 600);
    assert.equal(row.effectiveOutputTokensPerSecond, 100); assert.equal(row.tokens.reasoning, 25);
    assert.equal(row.tokens.cacheWrite, null); assert.equal(row.tokens.totalTokens, null);
    assert.equal(row.effectiveProvider, null); assert.equal(row.gateway, "openrouter");
    const savedUsage = JSON.parse(readFileSync(path.join(f.root, "usage.jsonl"), "utf8").trim()) as { requestId: string; attemptId: string };
    assert.equal(savedUsage.requestId, row.requestId); assert.equal(savedUsage.attemptId, row.attempts[0]?.attemptId);
    assert.equal(timing.snapshot().requests[0]?.requestId, row.requestId);
    assert.doesNotMatch(readFileSync(path.join(f.root, "performance.jsonl"), "utf8"), /SECRET_/);
  } finally { f.dispose(); }
});

await test("HTTP retries, errors, payload fingerprints and reported provider are recorded without changing responses", async () => {
  const f = fixture();
  try {
    f.recorder.start("primary", { reasoning: "medium", maxRetries: 2 });
    let attempts = 0;
    const hooks = f.recorder.instrument({ fetch: (() => { attempts++; f.setTime(attempts === 1 ? 100 : 500); return Promise.resolve(new Response("SECRET_BODY", { status: attempts === 1 ? 429 : 200, headers: { "retry-after": "0.2", "set-cookie": "SECRET_COOKIE" } })); }) as typeof fetch }, "openai-completions");
    const model = { provider: "openrouter", id: "vendor/model" } as Parameters<NonNullable<typeof hooks.onPayload>>[1];
    const payload = { messages: [{ content: "SECRET_PAYLOAD" }], tools: [{ name: "read" }], max_tokens: 1024, provider: { only: ["host"] } };
    assert.equal(await hooks.onPayload?.(payload, model), undefined);
    const first = await hooks.fetch?.("https://example.invalid"); assert.equal(first?.status, 429);
    f.setTime(300); const second = await hooks.fetch?.("https://example.invalid"); assert.equal(await second?.text(), "SECRET_BODY");
    await hooks.onProviderStreamEvent?.({ type: "message_start", message: { provider: "host", model: "model-version", service_tier: "standard" }, choices: [{ content: "SECRET_CONTENT" }] }, model);
    f.setTime(1000); f.recorder.event(end()); f.recorder.finish();
    const row = f.results().requests[0]; assert.ok(row);
    assert.equal(row.attempts.length, 2); assert.equal(row.attempts[0]?.status, 429);
    assert.equal(row.attempts[0].retryAfterMs, 200); assert.equal(row.attempts[1]?.waitBeforeMs, 200);
    assert.equal(row.effectiveProvider, "host"); assert.equal(row.responseModel, "model-version");
    assert.equal(row.sdkMaxRetriesConfigured, 2); assert.equal(row.maxOutputTokens, 1024);
    assert.equal(row.payloadHash?.length, 64); assert.equal(row.toolSchemaHash?.length, 64);
    assert.equal(row.toolsCount, 1); assert.equal(row.firstContentMs, null);
    assert.equal(row.providerInternalRetries, null);
    assert.doesNotMatch(readFileSync(path.join(f.root, "performance.jsonl"), "utf8"), /SECRET_/);
  } finally { f.dispose(); }
});

await test("incomplete and failed requests remain visible but cannot improve throughput; phases stay separate", () => {
  const f = fixture();
  try {
    f.recorder.start("primary"); f.setTime(100); f.recorder.event(end("error", 1000));
    f.recorder.start("primary"); f.setTime(200); f.recorder.start("reflection");
    f.setTime(400); f.recorder.event(end("stop", 20));
    f.recorder.start("recovery"); f.setTime(500); f.recorder.finish();
    const report = f.results();
    assert.deepEqual(report.requests.map(row => row.outcome), ["error", "incomplete", "completed", "incomplete"]);
    assert.equal(report.byPhase.primary?.measuredResponses, 0);
    assert.equal(report.byPhase.primary.effectiveOutputTokensPerSecond, null);
    assert.equal(report.byPhase.reflection?.effectiveOutputTokensPerSecond, 100);
    assert.equal(report.requests[3]?.tokens.output, null);
  } finally { f.dispose(); }
});

await test("transport failures save safe metadata and preserve the original exception", async () => {
  const f = fixture();
  try {
    f.recorder.start("primary");
    const error = new Error("SECRET_KEY in transport error");
    const hooks = f.recorder.instrument({ fetch: (() => Promise.reject(error)) as typeof fetch }, "openai-responses");
    assert.ok(hooks.fetch);
    f.setTime(50); await assert.rejects(hooks.fetch("https://example.invalid"), candidate => candidate === error);
    f.recorder.finish();
    const row = f.results().requests[0]; assert.ok(row);
    assert.equal(row.firstHeadersMs, null); assert.equal(row.attempts[0]?.errorKind, "transport_error");
    assert.equal(row.attempts[0].headersMs, null); assert.equal(row.attempts[0].endMs, 50);
    assert.doesNotMatch(readFileSync(path.join(f.root, "performance.jsonl"), "utf8"), /SECRET_/);
  } finally { f.dispose(); }
});

await test("tools spanning phases retain their initiating request and overlapping wall time", () => {
  const f = fixture();
  try {
    const timing = new ExecutionTiming(10000, false, f.clock);
    timing.setPhase("primary"); timing.startRequest("request-1");
    timing.event({ type: "message_end", message: { role: "assistant", stopReason: "toolUse" } });
    timing.event({ type: "tool_execution_start", toolName: "bash", toolCallId: "a", args: { command: "yarn test" } });
    f.setTime(20); timing.event({ type: "tool_execution_start", toolName: "read", toolCallId: "b" });
    f.setTime(30); timing.setPhase("reflection");
    f.setTime(40); timing.event({ type: "tool_execution_end", toolCallId: "a" });
    f.setTime(50); timing.event({ type: "tool_execution_end", toolCallId: "b" });
    const report = timing.snapshot();
    assert.equal(report.toolWallMs, 50); assert.equal(report.toolSummedMs, 70);
    assert.equal(report.tools[0]?.phase, "primary"); assert.equal(report.tools[0].requestId, "request-1");
    assert.equal(report.tools[0].category, "validation"); assert.equal(report.tools[1]?.category, "read");
  } finally { f.dispose(); }
});

await test("real Pi HTTP adapter preserves payload/response observers and streams through the instrumented fetch offline", async () => {
  const f = fixture();
  try {
    const { streamSimple } = await import("@earendil-works/pi-ai/api/openai-completions");
    let payloadObserved = false; let headersObserved = false; let transportCalls = 0;
    f.recorder.start("primary");
    const options = f.recorder.instrument({ apiKey: "OFFLINE_TEST", maxRetries: 0,
      onPayload: () => { payloadObserved = true; return undefined; },
      onResponse: () => { headersObserved = true; },
      fetch: (() => {
        transportCalls++;
        const chunk = { id: "response-offline", object: "chat.completion.chunk", created: 0, model: "model-version", provider: "offline-host",
          choices: [{ index: 0, delta: { content: "SECRET_TEXT" }, finish_reason: null }] };
        const final = { ...chunk, choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 3, total_tokens: 13 } };
        return Promise.resolve(new Response(`data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify(final)}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } }));
      }) as typeof fetch,
    }, "openai-completions");
    const response = streamSimple({ id: "test-model", name: "Offline", provider: "openrouter", api: "openai-completions", baseUrl: "https://example.invalid/v1",
      reasoning: false, input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 4096, maxTokens: 1024 },
    normalizeContext({ messages: [{ role: "user", content: "SECRET_PROMPT", timestamp: 0 }] }), options);
    for await (const event of response) {
      f.setTime(f.clock() + 10);
      if (event.type === "text_delta") f.recorder.event({ type: "message_update", assistantMessageEvent: event });
      if (event.type === "done") f.recorder.event({ type: "message_end", message: event.message });
      if (event.type === "error") assert.fail(event.error.errorMessage);
    }
    f.recorder.finish();
    const row = f.results().requests[0]; assert.ok(row);
    assert.equal(transportCalls, 1); assert.equal(payloadObserved, true); assert.equal(headersObserved, true);
    assert.equal(row.outcome, "completed"); assert.equal(row.tokens.output, 3);
    assert.notEqual(row.firstTextMs, null); assert.equal(row.attempts[0]?.status, 200);
    assert.equal(row.effectiveProvider, "offline-host"); assert.equal(row.responseModel, "model-version");
    assert.doesNotMatch(readFileSync(path.join(f.root, "performance.jsonl"), "utf8"), /SECRET_|OFFLINE_TEST/);
  } finally { f.dispose(); }
});
