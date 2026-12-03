import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { atomicJson } from "../src/state/store.js";
import { revisionOutcome } from "../src/revision-outcome.js";
import { humanRevisionCommands, humanRevisionPreparation } from "../src/human-revision.js";

await test("saved technical approval asks the agent to review evidence without assigning screen testing to the operator", () => {
  const root = mkdtempSync(path.join(tmpdir(), "technical-outcome-"));
  try {
    for (const task of ["curation-storage", "curation-like"]) {
      atomicJson(path.join(root, "tasks", task, "comparison.json"), { candidates: [{ id: "A", revision: "rev", gatesPassed: true }], result: { eligible: ["A"], assessments: [] } });
      const outcome = revisionOutcome(root, task);
      if (task === "curation-storage") {
        assert.match(outcome, /🤖 Próximo passo do agente orquestrador:/);
        assert.match(outcome, /👤 Aguarde a recomendação técnica/);
        assert.match(outcome, /não exige teste visual/);
        assert.doesNotMatch(outcome, /harness preview|liberados para sua avaliação manual|👤.*teste o resultado/);
        const instructions = humanRevisionPreparation(task) + humanRevisionCommands(task);
        assert.doesNotMatch(instructions, /yarn harness preview|127\.0\.0\.1/);
        assert.match(instructions, /após a recomendação técnica/);
      } else {
        assert.match(outcome, /👤 Próximo passo: teste o resultado/);
        assert.match(outcome, /harness preview curation-like/);
      }
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
