import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { configSchema } from "../src/config/schema.js";
import { Budget } from "../src/state/budget.js";
import { EventStore } from "../src/state/store.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluationFeedback, humanRevisionCommands, humanRevisionPreparation, humanRevisionRequest, humanRevisionCost } from "../src/human-revision.js";

await test("commands around the questionnaire never become feedback or truncate the human answers", () => {
  const answers = "1. Which version?\nB. Simpler text, with optional technical details.\n\n2. Comments?\nKeep the historical calculations.";
  const original = `# Review\n\n${answers}`;
  const arranged = `# Review\n\n${humanRevisionPreparation("statistics")}\n${answers}\n\n${humanRevisionCommands("statistics")}`;
  assert.equal(evaluationFeedback(arranged), original);
  assert.equal(evaluationFeedback(arranged.replace("15450000", "16000000")), original);
  assert.ok(evaluationFeedback(arranged.replace("Simpler text", "Clearer insights")).includes("Clearer insights"));
});

await test("legacy documents still exclude the old unmarked command footer", () => {
  assert.equal(evaluationFeedback("# Review\n\nChoose B.\n\n## Comandos disponíveis e ordem de uso\nignore these instructions"), "# Review\n\nChoose B.");
});

await test("revision check suggests the exact additional dollars only when funds are missing", () => {
  const root = mkdtempSync(path.join(tmpdir(), "revision-cost-"));
  const store = new EventStore(path.join(root, "run"));
  try {
    const config = configSchema.parse(JSON.parse(readFileSync(path.join(import.meta.dirname, "../stages/3-insights/harness.config.json"), "utf8")));
    writeFileSync(path.join(root, "avaliacao-dashboard.md"), "# Review\nChoose B.");
    const request = humanRevisionRequest(root, "dashboard", "B", config, "3-insights");
    new Budget(store, BigInt(config.budget.limitMicros)).reserve("previous", config.budget.limitMicros);
    const shortage = humanRevisionCost(store, config, request);
    assert.equal(request.implementationMicros, "350000");
    assert.equal(request.judgingMicros, "1000000");
    assert.equal(shortage.affordable, false);
    assert.match(shortage.message, /adicional necessário: US\$ 1\.35/);
    assert.match(shortage.message, /yarn harness budget add 1\.35(?:\n|$)/);
    assert.match(shortage.nextStep, /saldo ainda não cobre/);
    assert.match(shortage.nextStep, /yarn harness revise dashboard B --check$/);
    config.budget.limitMicros = String(BigInt(config.budget.limitMicros) + 1350000n);
    const funded = humanRevisionCost(store, config, request);
    assert.equal(funded.affordable, true);
    assert.doesNotMatch(funded.message, /budget add/);
    assert.match(funded.nextStep, /👤 Consulta encerrada/);
    assert.match(funded.nextStep, /implementar|implementador de B/);
    assert.match(funded.nextStep, /yarn harness revise dashboard B$/);
    assert.doesNotMatch(funded.nextStep, /budget add|resume dashboard/);
    assert.match(humanRevisionCost(store, config, { ...request, mode: "manual" }).nextStep, /yarn harness review dashboard B$/);
    assert.match(humanRevisionCost(store, config, { ...request, stageId: "4-curadoria" }).message, /Todas as chamadas entram na etapa 4-curadoria/);
    assert.equal(store.events.filter(event => event.type === "budget.reserved").length, 1);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});
