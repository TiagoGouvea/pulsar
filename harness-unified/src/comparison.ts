import { z } from "zod";

export const findingSchema = z.object({ criterion: z.string(), severity: z.enum(["minor", "major", "blocker"]), evidence: z.string().min(1), description: z.string().min(1) });
export const assessmentSchema = z.object({
  judge: z.string(),
  candidates: z.array(z.object({ id: z.string(), eligible: z.boolean(), findings: z.array(findingSchema) })),
  preference: z.string().nullable(), reason: z.string().min(1),
});
export type Assessment = z.infer<typeof assessmentSchema>;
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
