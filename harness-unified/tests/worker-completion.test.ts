import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { invokeWorker } from "../src/worker.js";
import { configSchema } from "../src/config/schema.js";
import { Budget } from "../src/state/budget.js";
import { EventStore } from "../src/state/store.js";
import { ExecutionLimitError } from "../src/turn-limit.js";

type WorkerOptions = Parameters<typeof invokeWorker>[0];
async function scenario(mode: "complete" | "next-request") {
  const root = mkdtempSync(path.join(tmpdir(), "unified-worker-cost-"));
  const store = new EventStore(root);
  const config = configSchema.parse({ schemaVersion: 1, project: { id: "test", workspace: "app" }, models: { a: { adapter: "pi", modelId: "test-model", family: "test", credentialEnv: "HARNESS_FAKE_WORKER_KEY", reservationMicros: "250000", timeoutMinutes: 1 } }, roles: {}, budget: { limitMicros: "5000000" } });
  let cost = 0; let prompts = 0; let requests = 0; let aborts = 0;
  const listeners = new Set<(event: unknown) => void>();
  const messages: unknown[] = [];
  const session = {
    messages, thinkingLevel: "off", settingsManager: { setRetryEnabled() {} },
    agent: { streamFunction: (...args: unknown[]) => { void args; requests++; return undefined; } },
    subscribe(listener: (event: unknown) => void) { listeners.add(listener); return () => listeners.delete(listener); },
    setActiveToolsByName() {}, setThinkingLevel() {}, dispose() {},
    getSessionStats: () => ({ cost }), abort: () => { aborts++; return Promise.resolve(); },
    prompt: () => {
      prompts++; cost = 0.27;
      messages.push({ role: "assistant", content: [{ type: "text", text: mode === "complete" ? '{"summary":"implemented"}' : "" }], stopReason: mode === "complete" ? "stop" : "toolUse" });
      if (mode === "next-request") session.agent.streamFunction({}, {}, {});
      else for (const listener of listeners) listener({ type: "turn_end" });
      return Promise.resolve();
    },
  };
  const previous = process.env.HARNESS_FAKE_WORKER_KEY;
  process.env.HARNESS_FAKE_WORKER_KEY = "offline-test";
  try {
    const options: WorkerOptions = {
      store, config, alias: "a", cwd: root, taskId: "storage", role: "implementer", prompt: "work", readOnly: false,
      runtimeFactory: (() => Promise.resolve({ setRuntimeApiKey: () => Promise.resolve(), getModel: () => ({ reasoning: false, cost: {} }) })) as unknown as NonNullable<WorkerOptions["runtimeFactory"]>,
      sessionFactory: (() => Promise.resolve({ session })) as unknown as NonNullable<WorkerOptions["sessionFactory"]>,
    };
    if (mode === "complete") {
      const response = await invokeWorker(options);
      const result = JSON.parse(readFileSync(path.join(root, "calls", response.callId, "result.json"), "utf8")) as { retainedAfterCostLimit: boolean; completion: { stopReason: string } };
      assert.equal(result.retainedAfterCostLimit, true);
      assert.equal(result.completion.stopReason, "stop");
      assert.equal(store.events.some(event => event.type === "call.failed"), false);
      assert.ok(store.events.some(event => event.type === "call.completed_over_limit"));
      assert.equal(aborts, 0);
    } else {
      await assert.rejects(invokeWorker(options), error => error instanceof ExecutionLimitError && error.detail.reason === "cost");
      assert.equal(requests, 0);
      assert.equal(store.events.some(event => event.type === "call.completed"), false);
      assert.equal(aborts, 1);
    }
    assert.equal(prompts, 1);
    assert.equal(new Budget(store, 5_000_000n).summary().reservedMicros, "270000");
    assert.equal(store.events.some(event => event.type === "reflection.collected"), false);
  } finally {
    if (previous === undefined) delete process.env.HARNESS_FAKE_WORKER_KEY;
    else process.env.HARNESS_FAKE_WORKER_KEY = previous;
    store.close(); rmSync(root, { recursive: true, force: true });
  }
}
await test("complete implementation above cost allowance is preserved for gates without retry/reflection", () => scenario("complete"));
await test("primary allowance is enforced before sending another provider request", () => scenario("next-request"));
