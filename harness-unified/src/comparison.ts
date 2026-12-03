import { z } from "zod";

export const findingSchema = z.object({ criterion: z.string(), severity: z.enum(["minor", "major", "blocker"]), evidence: z.string().min(1), description: z.string().min(1) });
export const adrComplianceSchema = z.object({ adrId: z.string(), status: z.enum(["compliant", "violated", "not_applicable", "insufficient_evidence"]), evidence: z.string().min(1), reason: z.string().min(1) });
export const assessmentSchema = z.object({
  judge: z.string(),
  candidates: z.array(z.object({ id: z.string(), eligible: z.boolean(), findings: z.array(findingSchema), adrCompliance: z.array(adrComplianceSchema).optional() })),
  preference: z.string().nullable(), reason: z.string().min(1),
});
export type Assessment = z.infer<typeof assessmentSchema>;

export function gateRejectedCandidate(id: string): Assessment["candidates"][number] {
  return { id, eligible: false, findings: [{ criterion: "Gates obrigatórios", severity: "blocker", evidence: `Candidato ${id}: gates.json`, description: "Reprovado pela validação local. Não foi enviado ao julgador e não é elegível." }] };
}

/** Never let a model approve an excluded candidate or erase findings on a reviewed candidate. */
export function applyGateEligibility(assessment: Assessment, candidates: { id: string; gatesPassed: boolean }[]) {
  const ids = assessment.candidates.map(candidate => candidate.id);
  const expected = candidates.filter(candidate => candidate.gatesPassed).map(candidate => candidate.id);
  if (new Set(ids).size !== ids.length || ids.some(id => !candidates.some(candidate => candidate.id === id)) || expected.some(id => !ids.includes(id))) throw new Error("Julgamento incompleto dos candidatos com gates aprovados.");
  if (assessment.preference !== null && !candidates.some(candidate => candidate.id === assessment.preference)) throw new Error("Preferência desconhecida.");
  const excluded = candidates.filter(candidate => !candidate.gatesPassed);
  const discardedIds = ids.filter(id => excluded.some(candidate => candidate.id === id));
  const reviewed = assessment.candidates.filter(candidate => expected.includes(candidate.id));
  return { discardedIds, assessment: { ...assessment,
    candidates: [...reviewed, ...excluded.map(candidate => gateRejectedCandidate(candidate.id))],
    preference: excluded.some(candidate => candidate.id === assessment.preference) ? null : assessment.preference,
  } };
}

export function consolidate(candidateIds: string[], assessments: Assessment[]) {
  if (assessments.length < 2 || new Set(assessments.map(a => a.judge)).size !== assessments.length) throw new Error("Dois julgadores distintos são necessários.");
  for (const assessment of assessments) {
    assessmentSchema.parse(assessment);
    const ids = assessment.candidates.map(c => c.id);
    if (ids.length !== candidateIds.length || new Set(ids).size !== ids.length || ids.some(id => !candidateIds.includes(id))) throw new Error("Avaliação incompleta de candidatos.");
    if (assessment.preference !== null && !candidateIds.includes(assessment.preference)) throw new Error("Preferência desconhecida.");
  }
  const eligible = candidateIds.filter(id => assessments.every(a => a.candidates.some(c => c.id === id && c.eligible && !c.findings.some(f => f.severity !== "minor"))));
  const preference = assessments[0]?.preference ?? null;
  const unanimous = preference !== null && eligible.includes(preference) && assessments.every(a => a.preference === preference);
  return { eligible, preference: unanimous ? preference : null, status: eligible.length === 0 ? "no_eligible_candidate" : unanimous ? "provisional" : "awaiting_human", assessments };
}
