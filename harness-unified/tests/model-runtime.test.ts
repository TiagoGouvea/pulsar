import { test } from "node:test";
import assert from "node:assert/strict";
import { createModelRuntime } from "../src/model-runtime.js";
import { boundProviderRequests } from "../src/provider-policy.js";

await test("Terra uses direct OpenAI Responses with medium effort and bounded output, without inference", async () => {
  const runtime = await createModelRuntime();
  await runtime.setRuntimeApiKey("openai", "sk-offline-fake-key");
  const model = runtime.getModel("openai", "gpt-6.1-terra");
  assert.ok(model);
  assert.equal(model.api, "openai-responses");
  assert.equal(model.baseUrl, "https://api.openai.com/v1");
  assert.equal(model.cost.output, 5);
  assert.equal(model.cost.tiers?.[0]?.inputTokensAbove, 272000);
  let payload: Record<string, unknown> | undefined;
  let requests = 0;
  await runtime.streamSimple(model, { messages: [{ role: "user", content: "Offline payload probe", timestamp: 0 }] }, {
    reasoning: "medium", maxTokens: 8192, maxRetries: 0,
    fetch: () => { requests++; throw new Error("Network forbidden"); },
    onPayload: body => { payload = body as Record<string, unknown>; throw new Error("Payload intercepted offline"); },
  }).result();
  assert.ok(payload);
  assert.equal(payload.model, "gpt-6.1-terra");
  assert.equal((payload.reasoning as { effort: string }).effort, "medium");
  assert.equal(payload.max_output_tokens, 8192);
  assert.equal(requests, 0);
});

await test("new judges support reasoning off; GLM estimate is explicit and no CLI route is needed", async () => {
  const runtime = await createModelRuntime();
  const haiku = runtime.getModel("openrouter", "anthropic/claude-haiku-5.5");
  assert.ok(haiku);
  assert.notEqual(haiku.thinkingLevelMap?.off, null);
  assert.equal(runtime.getModel("openrouter", "deepseek/deepseek-v4.1-flash-1017")?.thinkingLevelMap?.off, "none");
  assert.equal(runtime.getModel("openrouter", "z-ai/glm-5.3")?.cost.input, 0.0699);
});

await test("auxiliary requests receive smaller output caps than productive requests", async () => {
  let cap = 8192;
  const sent: (number | undefined)[] = [];
  const stream = ((...args: Parameters<Parameters<typeof boundProviderRequests>[0]["agent"]["streamFunction"]>) => { sent.push(args[2]?.maxTokens); return Promise.reject(new Error("offline")); });
  const session = { agent: { streamFunction: stream }, settingsManager: { setRetryEnabled: () => undefined } } as Parameters<typeof boundProviderRequests>[0];
  boundProviderRequests(session, () => cap);
  const invoke = () => session.agent.streamFunction({} as never, {} as never);
  await assert.rejects(Promise.resolve(invoke()));
  cap = 2048;
  await assert.rejects(Promise.resolve(invoke()));
  cap = 1024;
  await assert.rejects(Promise.resolve(invoke()));
  assert.deepEqual(sent, [8192, 2048, 1024]);
});
