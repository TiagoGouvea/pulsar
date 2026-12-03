import type { Assessment } from "./comparison.js";

const filePattern = /[\w./-]+\.(?:tsx?|jsx?|json|rules|md|ya?ml|css|html)\b/i;
const reassuringPattern = /não (?:é|há|houve|foi|constitui|representa)\s+(?:uma?\s+)?(?:violação|reprovação|enfraquecimento(?: direto)?|achado bloqueante|bloqueante|falha|defeito)|sem achado bloqueante|não bloqueante|\baceitável\b|cobertura (?:adequada|razoável)/i;

/** A blocking finding must cite a file and must not describe itself as acceptable; otherwise it is recorded as a minor limitation and cannot start a paid correction. */
export function applyCoherenceGuard(assessment: Assessment): { assessment: Assessment; downgraded: { candidateId: string; criterion: string; reason: string }[] } {
  const downgraded: { candidateId: string; criterion: string; reason: string }[] = [];
  const candidates = assessment.candidates.map(candidate => ({ ...candidate, findings: candidate.findings.map(finding => {
    if (finding.severity === "minor" || finding.criterion.startsWith("ADR ") || finding.criterion.startsWith("Gates obrigatórios")) return finding;
    const reason = !filePattern.test(finding.evidence) ? "sem arquivo ou trecho citado na evidência" : reassuringPattern.test(`${finding.evidence} ${finding.description}`) ? "a própria descrição afirma que não é violação ou que é aceitável" : undefined;
    if (!reason) return finding;
    downgraded.push({ candidateId: candidate.id, criterion: finding.criterion, reason });
    return { ...finding, severity: "minor" as const, description: `[Rebaixado de ${finding.severity} pelo harness: ${reason}] ${finding.description}` };
  }) }));
  return { assessment: { ...assessment, candidates }, downgraded };
}
