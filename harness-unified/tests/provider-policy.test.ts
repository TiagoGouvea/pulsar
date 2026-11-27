import { test } from "node:test";
import assert from "node:assert/strict";
import { boundProviderRequests, judgeThinkingLevel, MAX_OUTPUT_TOKENS, providerRejected } from "../src/provider-policy.js";

await test("all session requests cap output tokens and disable automatic retry", () => {
  const sent: (number | undefined)[] = [];
  let retries = true;
  const stream = ((...args: Parameters<Parameters<typeof boundProviderRequests>[0]["agent"]["streamFunction"]>) => { sent.push(args[2]?.maxTokens); return Promise.reject(new Error("mock")); });
  const session = { agent: { streamFunction: stream }, settingsManager: { setRetryEnabled: (enabled: boolean) => { retries = enabled; } } } as Parameters<typeof boundProviderRequests>[0];
  boundProviderRequests(session);
  const original = session.agent.streamFunction;
  const model = {} as Parameters<typeof original>[0];
  const context = {} as Parameters<typeof original>[1];
  return Promise.all([original(model, context, { maxTokens: 915743 }), original(model, context), original(model, context, { maxTokens: 1024 })].map(async result => { await assert.rejects(Promise.resolve(result)); })).then(() => {
    assert.deepEqual(sent, [MAX_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS, 1024]);
    assert.equal(retries, false);
    assert.equal(providerRejected(new Error("402: requires more credits")), true);
    assert.equal(providerRejected(new Error("lint failed")), false);
  });
});

await test("single-turn judge mode disables compaction and ends despite a continuation request", async () => {
  const { boundJudgeSession } = await import("../src/provider-policy.js");
  let compaction = true;
  let boundaries = 0;
  const session: Parameters<typeof boundJudgeSession>[0] = {
    agent: { finishTurn: () => { boundaries += 1; return Promise.resolve({ action: "continue" as const }); } },
    setAutoCompactionEnabled: enabled => { compaction = enabled; },
  };
  boundJudgeSession(session);
  const finish = session.agent.finishTurn;
  assert.ok(finish);
  assert.deepEqual(await finish({} as Parameters<typeof finish>[0]), { action: "end" });
  assert.equal(boundaries, 1);
  assert.equal(compaction, false);
});

await test("judge reasoning uses each model's supported off setting before any network request", async () => {
  const { ModelRuntime } = await import("@earendil-works/pi-coding-agent");
  const { InMemoryCredentialStore } = await import("@earendil-works/pi-ai");
  const runtime = await ModelRuntime.create({ allowModelNetwork: false, modelsPath: null, credentials: new InMemoryCredentialStore() });
  await runtime.setRuntimeApiKey("openrouter", "offline-fake-key");
  for (const [id, effort] of [["google/gemini-3.8-flash", "low"], ["deepseek/deepseek-v4.1-flash-1017", "none"]] as const) {
    const model = runtime.getModel("openrouter", id);
    assert.ok(model);
    const level = judgeThinkingLevel(model);
    let payload: Record<string, unknown> | undefined;
    let requests = 0;
    await runtime.streamSimple(model, { messages: [{ role: "user", content: "Return JSON only", timestamp: 0 }] }, {
      maxTokens: MAX_OUTPUT_TOKENS, ...(level === "off" ? {} : { reasoning: level }), maxRetries: 0,
      fetch: () => { requests += 1; throw new Error("Network forbidden"); },
      onPayload: body => { payload = body as Record<string, unknown>; throw new Error("Offline payload intercepted"); },
    }).result();
    assert.ok(payload);
    assert.deepEqual(payload.reasoning, { effort });
    assert.equal(payload.max_tokens ?? payload.max_completion_tokens, MAX_OUTPUT_TOKENS);
    assert.equal(requests, 0);
  }
});
