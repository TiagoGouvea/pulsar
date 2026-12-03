import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EventStore } from "../src/state/store.js";
import { collectAdrProposals, adrProposalsReport } from "../src/adr-proposals.js";

const context = { taskId: "feature", alias: "coder-a", modelId: "model-a", callId: "call-1", role: "implementer" };
const proposal = { title: "Immutable snapshots", scope: "application", context: "History must survive editing.", decision: "Never update saved snapshots.", consequences: "Store evidence at write time.", verification: "Emulator rejects updates.", evidence: ["firestore.rules"] };
await test("ADR proposals remain pending, deduplicate replay and preserve human review notes without finance or approval", () => {
  const root = mkdtempSync(path.join(tmpdir(), "adr-proposals-")); const store = new EventStore(root);
  try {
    const text = JSON.stringify({ learned: ["A rule"], adrProposals: [proposal] });
    assert.equal(collectAdrProposals(store, context, text), 1);
    const file = path.join(root, "tasks/feature/adr-proposals/REVIEW.md");
    writeFileSync(file, readFileSync(file, "utf8") + "\nHuman note: review next week.\n");
    collectAdrProposals(store, context, text);
    assert.equal(store.events.filter(event => event.type === "adr_proposal.collected").length, 1);
    assert.match(readFileSync(file, "utf8"), /Human note: review next week/);
    const event = store.events.find(event => event.type === "adr_proposal.collected"); assert.ok(event);
    const saved = JSON.parse(readFileSync(path.join(root, String(event.payload.file)), "utf8")) as { status: string; requiresHumanApproval: boolean };
    assert.equal(saved.status, "proposed"); assert.equal(saved.requiresHumanApproval, true);
    assert.ok(!store.events.some(event => event.type.startsWith("budget.") || event.type.startsWith("call.") || event.type === "adr.accepted"));
    assert.match(adrProposalsReport(store, "feature"), /aguardando sua avaliação/);
    assert.match(adrProposalsReport(store, "other"), /Nenhuma proposta/);
    const forged = JSON.stringify({ adrProposals: [{ ...proposal, status: "accepted" }] });
    assert.equal(collectAdrProposals(store, { ...context, callId: "forged" }, forged), 0);
    assert.ok(store.events.some(event => event.type === "llm_json.repair_unresolved" && event.payload.callId === "forged"));
    assert.equal(collectAdrProposals(store, { ...context, callId: "legacy" }, JSON.stringify({ learned: ["Old reflection"] })), 0);
    assert.equal(collectAdrProposals(store, { ...context, callId: "broken" }, "not JSON"), 0);
    assert.ok(store.events.some(event => event.type === "adr_proposals.unavailable"));
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});

await test("the existing reflection collects an ADR without a third prompt or changing the productive response", async () => {
  const { invokeWorker, reflectionPrompt } = await import("../src/worker.js");
  const { configSchema } = await import("../src/config/schema.js");
  type Options = Parameters<typeof invokeWorker>[0];
  const root = mkdtempSync(path.join(tmpdir(), "adr-worker-")); const store = new EventStore(root);
  const previous = process.env.HARNESS_ADR_TEST_KEY; process.env.HARNESS_ADR_TEST_KEY = "offline-only";
  const prompts: string[] = []; const messages: unknown[] = []; let cost = 0; let last = "";
  const session = {
    messages, thinkingLevel: "off", settingsManager: { setRetryEnabled() {} }, agent: { streamFunction() {} },
    subscribe() { return () => {}; }, setActiveToolsByName() {}, setThinkingLevel() {}, dispose() {},
    getSessionStats: () => ({ cost }), getLastAssistantText: () => last, abort: () => Promise.resolve(),
    prompt(text: string) {
      prompts.push(text); cost += 0.01;
      last = prompts.length === 1 ? '{"summary":"done"}' : JSON.stringify({ learned: [], adrProposals: [proposal] });
      messages.push({ role: "assistant", content: [{ type: "text", text: last }], stopReason: "stop" });
      return Promise.resolve();
    },
  };
  try {
    const config = configSchema.parse({ schemaVersion: 1, project: { id: "test", workspace: "app" }, models: { a: { adapter: "pi", modelId: "test-model", family: "test", credentialEnv: "HARNESS_ADR_TEST_KEY", reservationMicros: "250000", timeoutMinutes: 1 } }, roles: {}, budget: { limitMicros: "5000000" } });
    const result = await invokeWorker({ store, config, alias: "a", cwd: root, taskId: "feature", role: "implementer", prompt: "work", readOnly: false,
      runtimeFactory: (() => Promise.resolve({ setRuntimeApiKey: () => Promise.resolve(), getModel: () => ({ reasoning: false, cost: {} }) })) as unknown as NonNullable<Options["runtimeFactory"]>,
      sessionFactory: (() => Promise.resolve({ session })) as unknown as NonNullable<Options["sessionFactory"]>,
    });
    assert.deepEqual(prompts, ["work", reflectionPrompt]);
    assert.equal(result.text, '{"summary":"done"}');
    assert.equal(store.events.filter(event => event.type === "call.started").length, 1);
    assert.equal(store.events.filter(event => event.type === "budget.reserved").length, 2);
    assert.equal(store.events.filter(event => event.type === "adr_proposal.collected").length, 1);
    assert.equal(store.events.some(event => event.type === "call.failed"), false);
  } finally {
    if (previous === undefined) delete process.env.HARNESS_ADR_TEST_KEY; else process.env.HARNESS_ADR_TEST_KEY = previous;
    store.close(); rmSync(root, { recursive: true, force: true });
  }
});
