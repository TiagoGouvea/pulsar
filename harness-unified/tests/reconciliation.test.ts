import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { configSchema } from "../src/config/schema.js";
import { Budget } from "../src/state/budget.js";
import { atomicJson, EventStore } from "../src/state/store.js";
import { reconcileCharges } from "../src/reconciliation.js";

function fixture(provider = "openrouter", assistantMessages = 1, trace = "verified") {
  const directory = mkdtempSync(path.join(tmpdir(), "reconcile-costs-")); const store = new EventStore(directory);
  const config = configSchema.parse({ schemaVersion: 1, project: { id: "app", workspace: "../app" }, models: { coder: { adapter: "pi", modelId: "model", provider, family: "family", credentialEnv: "TEST_PROVIDER_KEY" } }, roles: {}, budget: { limitMicros: "1000000" } });
  const budget = new Budget(store, 1000000n); budget.reserve("call", "700000");
  store.append("call.started", { callId: "call", alias: "coder", adapter: "pi", modelId: "model" });
  store.append("call.request_usage", { callId: "call", phase: "primary", responseId: "gen-primary", provider, stopReason: "stop", estimatedCostUsd: 0.001 });
  if (trace !== "missing-http") store.append("call.request_performance", { callId: "call", phase: "primary", responseId: "gen-primary", outcome: "completed", attempts: trace === "retry" ? [{ status: 500 }, { status: 200 }] : [{ status: 200 }] });
  atomicJson(path.join(directory, "calls/call/result.json"), { usage: { assistantMessages }, completion: { stopReason: "stop" } });
  store.append("call.completed", { callId: "call" }); budget.uncertain("call");
  return { directory, store, config, budget, close: () => { store.close(); rmSync(directory, { recursive: true, force: true }); } };
}

await test("provider receipts release only the actual confirmed difference, separately for primary and reflection, without exposing credentials", async () => {
  const f = fixture();
  try {
    f.budget.reserve("call:reflection", "50000"); f.budget.uncertain("call:reflection");
    f.store.append("call.request_usage", { callId: "call", phase: "reflection", responseId: "gen-reflection", provider: "openrouter", stopReason: "stop" });
    f.store.append("call.request_performance", { callId: "call", phase: "reflection", responseId: "gen-reflection", outcome: "completed", attempts: [{ status: 200 }] });
    const fetcher: typeof fetch = (input, init) => {
      assert.equal(init?.method, "GET");
      assert.equal(new Headers(init.headers).get("Authorization"), "Bearer private-test-key");
      const id = new URL(input instanceof Request ? input.url : input).searchParams.get("id");
      return Promise.resolve(new Response(JSON.stringify({ data: { id, is_byok: false, total_cost: id === "gen-primary" ? 0.02 : 0.003 } })));
    };
    const report = await reconcileCharges(f.store, f.config, { fetcher, environment: { TEST_PROVIDER_KEY: "private-test-key" } });
    assert.equal(report.reconciledReservations, 2);
    assert.equal(report.budget.confirmedMicros, "23000");
    assert.equal(report.budget.reservedMicros, "0");
    assert.equal(report.releasedMicros, "727000");
    assert.doesNotMatch(readFileSync(path.join(f.directory, "events.jsonl"), "utf8"), /private-test-key/);
    f.budget.uncertain("call");
    assert.equal(f.budget.summary().confirmedMicros, "23000");
    const again = await reconcileCharges(f.store, f.config, { fetcher: () => Promise.reject(new Error("must not query again")) });
    assert.equal(again.lookups, 0); assert.equal(again.reconciledReservations, 0);
    assert.equal(f.store.events.filter(event => event.type === "call.started").length, 1);
  } finally { f.close(); }
});

await test("dry runs never fetch or settle, and catalog estimates cannot release reserves", async () => {
  const f = fixture();
  try {
    const count = f.store.events.length;
    const report = await reconcileCharges(f.store, f.config, { dryRun: true, fetcher: () => Promise.reject(new Error("must not fetch")) });
    assert.equal(report.reconciledReservations, 0);
    assert.equal(report.budget.reservedMicros, "700000");
    assert.equal(f.store.events.length, count);
  } finally { f.close(); }
});

await test("unrelated IDs, failed lookups, BYOK, missing responses and direct OpenAI estimates remain uncertain", async () => {
  for (const mode of ["wrong-id", "byok", "http-error", "missing-message", "openai", "missing-http", "retry"]) {
    const f = fixture(mode === "openai" ? "openai" : "openrouter", mode === "missing-message" ? 2 : 1, mode);
    try {
      const report = await reconcileCharges(f.store, f.config, { environment: { TEST_PROVIDER_KEY: "private" }, fetcher: () => Promise.resolve(mode === "http-error" ? new Response("unavailable", { status: 401 }) : new Response(JSON.stringify({ data: { id: mode === "wrong-id" ? "gen-other" : "gen-primary", is_byok: mode === "byok", total_cost: 0.01 } }))) });
      assert.equal(report.reconciledReservations, 0, mode);
      assert.equal(report.budget.reservedMicros, "700000", mode);
      assert.equal(report.budget.confirmedMicros, "0", mode);
      if (["missing-message", "openai", "missing-http", "retry"].includes(mode)) assert.equal(report.lookups, 0);
    } finally { f.close(); }
  }
});
