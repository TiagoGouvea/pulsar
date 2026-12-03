import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCoherenceGuard } from "../src/finding-coherence.js";
import type { Assessment } from "../src/comparison.js";

const base = (findings: Assessment["candidates"][number]["findings"]): Assessment => ({ judge: "judge-1", candidates: [{ id: "A", eligible: true, findings }], preference: null, reason: "r" });

await test("blocking findings without a file or that call themselves acceptable are downgraded and recorded", () => {
  const result = applyCoherenceGuard(base([
    { criterion: "APP-002", severity: "major", evidence: "O log mostra um erro de avaliação.", description: "Falta prova da paridade." },
    { criterion: "Testes", severity: "major", evidence: "tests/rules/a.spec.ts", description: "O diff não altera testes antigos; não é enfraquecimento direto." },
    { criterion: "Persistência", severity: "major", evidence: "src/repository.ts linha 40", description: "Grava antes de confirmar." },
    { criterion: "Detalhe", severity: "minor", evidence: "sem arquivo", description: "Nota." },
    { criterion: "Gates obrigatórios", severity: "blocker", evidence: "gates.json", description: "Reprovado." },
  ]));
  const severities = result.assessment.candidates[0]?.findings.map(finding => finding.severity);
  assert.deepEqual(severities, ["minor", "minor", "major", "minor", "blocker"]);
  assert.equal(result.downgraded.length, 2);
  assert.match(result.assessment.candidates[0]?.findings[0]?.description ?? "", /Rebaixado de major pelo harness.*Falta prova/);
});
