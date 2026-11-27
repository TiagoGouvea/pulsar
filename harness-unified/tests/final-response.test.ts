import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { completionState, ensureFinalResponse, finalResponsePrompt } from "../src/final-response.js";
import { EventStore } from "../src/state/store.js";
import { Budget } from "../src/state/budget.js";

const assistant = (text: string, stopReason = "stop", errorMessage?: string) => ({ role: "assistant", content: [{ type: "text", text }], stopReason, errorMessage });

class FakeSession {
  messages: unknown[];
  cost = 0.1;
  prompts: string[] = [];
  tools = ["bash", "edit"];
  aborts = 0;
  listeners = new Set<() => void>();
  onPrompt: (session: FakeSession) => void = session => { session.messages.push(assistant('{"summary":"Existing work","blockers":[]}')); };
  constructor(initial: unknown) { this.messages = [initial]; }
  prompt(text: string): Promise<void> {
    assert.deepEqual(this.tools, []);
    this.prompts.push(text);
    this.onPrompt(this);
    return Promise.resolve();
  }
  setActiveToolsByName(names: string[]) { this.tools = names; }
  getSessionStats() { return { cost: this.cost }; }
  subscribe(listener: () => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  abort(): Promise<void> { this.aborts += 1; return Promise.resolve(); }
}

async function fixture(body: (options: { session: FakeSession; store: EventStore; budget: Budget; callId: string; artifact: string }) => Promise<void>, budgetLimit = 3_000_000n) {
  const root = mkdtempSync(path.join(tmpdir(), "unified-response-"));
  const store = new EventStore(path.join(root, "state"));
  try {
    const budget = new Budget(store, budgetLimit);
    budget.reserve("primary", "1500000");
    await body({ session: new FakeSession(assistant("")), store, budget, callId: "primary", artifact: path.join(root, "call") });
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
}

await test("uses the final assistant message and never treats provider errors as success", () => {
  assert.equal(completionState([assistant("old success"), assistant("", "error", "Provider unavailable")]).usable, false);
  assert.equal(completionState([assistant("partial", "error", "Provider unavailable")]).usable, false);
  assert.equal(completionState([assistant("partial", "length")]).usable, false);
  assert.equal(completionState([assistant("next tool", "toolUse")]).usable, false);
  assert.equal(completionState([assistant("done")]).usable, true);
});

await test("a usable result needs no recovery request or extra reservation", async () => {
  await fixture(async options => {
    options.session.messages = [assistant("done")];
    assert.equal(await ensureFinalResponse(options), "done");
    assert.equal(options.session.prompts.length, 0);
    assert.equal(options.store.events.filter(e => e.type === "budget.reserved").length, 1);
  });
});

await test("empty completion recovers only the final response with tools disabled", async () => {
  await fixture(async options => {
    const text = await ensureFinalResponse(options);
    assert.match(text, /Existing work/);
    assert.deepEqual(options.session.prompts, [finalResponsePrompt]);
    assert.equal(options.budget.summary().uncertainMicros, "50000");
    assert.equal(options.session.listeners.size, 0);
    assert.equal(options.store.events.some(e => e.type === "response_recovery.completed"), true);
    const diagnostic = JSON.parse(readFileSync(path.join(options.artifact, "completion-primary.json"), "utf8")) as { usable: boolean };
    assert.equal(diagnostic.usable, false);
  });
});

await test("a second empty response blocks specifically and is never retried indefinitely", async () => {
  await fixture(async options => {
    options.session.messages = [assistant("", "error", "Provider failed")];
    options.session.onPrompt = session => { session.messages.push(assistant("", "error", "Provider still failed")); };
    await assert.rejects(ensureFinalResponse(options), /stopReason=error.*Provider failed.*Provider still failed/);
    assert.equal(options.session.prompts.length, 1);
    assert.equal(options.session.listeners.size, 0);
    assert.equal(options.budget.summary().uncertainMicros, "50000");
    assert.equal(options.store.events.some(e => e.type === "response_recovery.failed"), true);
  });
});

await test("recovery respects the total budget before making any extra request", async () => {
  await fixture(async options => {
    await assert.rejects(ensureFinalResponse(options), /orçamento disponível insuficiente/);
    assert.equal(options.session.prompts.length, 0);
    assert.equal(options.store.events.filter(e => e.type === "budget.reserved").length, 1);
  }, 1_500_000n);
});

await test("recovery aborts at its own cost limit and preserves the reason", async () => {
  await fixture(async options => {
    options.session.onPrompt = session => {
      session.cost += 0.051;
      for (const listener of session.listeners) listener();
      session.messages.push(assistant("partial"));
    };
    await assert.rejects(ensureFinalResponse(options), /Limite de custo estimado \(US\$ 0,05\)/);
    assert.equal(options.session.aborts, 1);
    assert.equal(options.session.listeners.size, 0);
  });
});

await test("recovery aborts at sixty seconds without starting another implementation", async context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  try {
    await fixture(async options => {
      options.session.onPrompt = session => { context.mock.timers.tick(60_000); session.messages.push(assistant("partial")); };
      await assert.rejects(ensureFinalResponse(options), /Limite de tempo \(60s\)/);
      assert.equal(options.session.aborts, 1);
      assert.equal(options.session.prompts.length, 1);
      assert.equal(options.session.listeners.size, 0);
    });
  } finally { context.mock.timers.reset(); }
});


await test("credit rejection is not retried as paid final-response recovery", async () => {
  await fixture(async options => {
    options.session.messages = [assistant("", "error", "402: This request requires more credits, or fewer max_tokens")];
    await assert.rejects(ensureFinalResponse(options), /Nenhuma recuperação paga/);
    assert.equal(options.session.prompts.length, 0);
    assert.equal(options.store.events.filter(event => event.type === "budget.reserved").length, 1);
  });
});


await test("response recovery cannot consume the reserve needed by the next judge", async () => {
  await fixture(async options => {
    await assert.rejects(ensureFinalResponse({ ...options, reserveFloorMicros: "500000" }), /Saldo protegido/);
    assert.equal(options.session.prompts.length, 0);
    assert.equal(options.store.events.filter(event => event.type === "budget.reserved").length, 1);
  }, 2000000n);
});
