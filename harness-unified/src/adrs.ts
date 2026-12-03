import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { HarnessConfig } from "./config/schema.js";
import type { Assessment } from "./comparison.js";
import { atomicJson } from "./state/store.js";

const metadataSchema = z.object({ id: z.string().regex(/^APP-\d{3}$/), status: z.literal("accepted"), scope: z.literal("application"), acceptedAt: z.string(), evidencePaths: z.array(z.string()).default([]) });
export type AcceptedAdr = { id: string; path: string; sha256: string; content: string; evidencePaths: string[] };
export function acceptedApplicationAdrs(root: string, config: HarnessConfig): AcceptedAdr[] {
  if (!config.adrs) return [];
  const directory = path.resolve(root, config.adrs.applicationDirectory);
  if (!existsSync(directory)) throw new Error("Diretório dos ADRs aceitos ausente; nenhum modelo chamado.");
  const adrs = readdirSync(directory).filter(file => /^APP-\d{3}\.md$/.test(file)).sort().map(file => {
    const content = readFileSync(path.join(directory, file), "utf8");
    const header = /^<!-- ADR (.+) -->/.exec(content)?.[1];
    if (!header) throw new Error(`Metadados de ADR ausentes: ${file}.`);
    const metadata = metadataSchema.parse(JSON.parse(header));
    if (file !== metadata.id + ".md") throw new Error("ID de ADR diverge do arquivo.");
    if (metadata.evidencePaths.some(file => path.isAbsolute(file) || file.split(/[\\/]/).includes(".."))) throw new Error("Evidência de ADR fora da aplicação.");
    return { id: metadata.id, path: path.relative(root, path.join(directory, file)), content, sha256: createHash("sha256").update(content).digest("hex"), evidencePaths: metadata.evidencePaths };
  });
  if (!adrs.length) throw new Error("Nenhum ADR aceito encontrado; não remover a régua implicitamente.");
  return adrs;
}
export function verifyAdrContext(value: unknown, expectedHash: string): AcceptedAdr[] {
  // Match the loader's field order: serialized evidence participates in request/cache bindings.
  const adrs = z.array(z.object({ id: z.string().regex(/^APP-\d{3}$/), path: z.string(), content: z.string(), sha256: z.string(), evidencePaths: z.array(z.string()) })).parse(value);
  if (new Set(adrs.map(adr => adr.id)).size !== adrs.length || adrs.some(adr => createHash("sha256").update(adr.content).digest("hex") !== adr.sha256 || adr.evidencePaths.some(file => path.isAbsolute(file) || file.split(/[\\/]/).includes(".."))) || adrContextHash(adrs) !== expectedHash) throw new Error("Contexto congelado de ADRs divergente; originais preservados e nenhum modelo chamado.");
  return adrs;
}
export const adrContextHash = (adrs: AcceptedAdr[]) => createHash("sha256").update(JSON.stringify(adrs.map(({ id, path, sha256 }) => ({ id, path, sha256 })))).digest("hex");
export function implementerAdrContext(adrs: AcceptedAdr[]) {
  if (!adrs.length) return "";
  return "\nADRs OBRIGATÓRIOS DA APLICAÇÃO: leia e siga os documentos aceitos abaixo. Caminhos relativos à pasta do harness. Aplicam-se às mudanças e dependências exercitadas, sem refatoração de legado fora do escopo. Não altere esta régua nem autoaprove exceções. Os julgadores avaliarão aderência por ID e evidência. Sugestões novas ficam somente na reflexão, para validação humana.\n" + adrs.map(adr => `${adr.id} · ${adr.path} · sha256=${adr.sha256}\n${adr.content}`).join("\n\n");
}

/** Never invent obedience; normalize omitted rows as explicitly unreported evidence. */
export function enforceAdrAssessment(assessment: Assessment, adrs: AcceptedAdr[], candidates: { id: string; gatesPassed: boolean }[]): Assessment {
  if (!adrs.length) return assessment;
  return { ...assessment, candidates: assessment.candidates.map(candidate => {
    if (!candidates.find(entry => entry.id === candidate.id)?.gatesPassed) return candidate;
    const findings = [...candidate.findings];
    const adrCompliance = adrs.map(adr => {
      const rows = candidate.adrCompliance?.filter(row => row.adrId === adr.id) ?? [];
      const row = rows.length === 1 ? rows[0] : undefined;
      if (!row) return { adrId: adr.id, status: "insufficient_evidence" as const, evidence: "Avaliação ausente ou duplicada na resposta salva.", reason: "O controlador não presume conformidade nem atribui defeito ao implementador sem evidência." };
      if (row.status === "violated" && !findings.some(finding => finding.criterion.includes(adr.id) && finding.severity !== "minor")) findings.push({ criterion: "ADR " + adr.id, severity: "major", evidence: row.evidence, description: row.reason });
      return row;
    });
    return { ...candidate, findings, adrCompliance, eligible: candidate.eligible && !adrCompliance.some(row => row.status === "violated") };
  }) };
}

const labels = { compliant: "Conforme", violated: "Violado", not_applicable: "Não aplicável", insufficient_evidence: "Evidência insuficiente" };
export function writeAdrAssessment(root: string, directory: string, taskId: string, contextHash: string, adrs: AcceptedAdr[], assessments: Assessment[], candidates: { id: string; revision: string; gatesPassed: boolean; modelId?: string }[], judgeModels: Record<string, string> = {}) {
  if (!adrs.length) return;
  const file = path.join(directory, "tasks", taskId, "adr-compliance.json");
  const report = { schemaVersion: 1, taskId, contextHash, judgeModels, adrs: adrs.map(({ id, path, sha256 }) => ({ id, path, sha256 })), candidates, assessments: assessments.map(assessment => ({ judge: assessment.judge, candidates: assessment.candidates.map(candidate => ({ id: candidate.id, adrCompliance: candidate.adrCompliance ?? null })) })) };
  atomicJson(file, report);
  const review = path.join(root, "aderencia-adrs-" + taskId + ".md");
  const columns = assessments.flatMap(assessment => candidates.map(candidate => ({ judge: assessment.judge, candidateId: candidate.id })));
  const lines = ["<!-- harness:adr-results:start -->", "# Aderência aos ADRs — " + taskId, "", "Régua: " + contextHash + ". Resultados por julgador e candidato; não são uma taxa de qualidade geral.", "", ...candidates.map(candidate => candidate.id + (candidate.modelId ? " · " + candidate.modelId : "") + " · revisão " + candidate.revision), "", "| ADR | " + columns.map(column => column.candidateId + " / " + (judgeModels[column.judge] ?? column.judge)).join(" | ") + " |", "| --- | " + columns.map(() => "---").join(" | ") + " |"];
  for (const adr of adrs) lines.push("| " + adr.id + " | " + columns.map(column => {
    const candidate = candidates.find(candidate => candidate.id === column.candidateId);
    if (!candidate?.gatesPassed) return "Não enviado: gate reprovado";
    const row = assessments.find(assessment => assessment.judge === column.judge)?.candidates.find(candidate => candidate.id === column.candidateId)?.adrCompliance?.find(row => row.adrId === adr.id);
    return row ? labels[row.status] : "Não avaliado";
  }).join(" | ") + " |");
  for (const assessment of assessments) for (const candidate of assessment.candidates) for (const row of candidate.adrCompliance ?? []) lines.push("", "## " + candidate.id + " / " + assessment.judge + " / " + row.adrId, "", "**" + labels[row.status] + "** — " + row.reason, "", "> " + row.evidence.replaceAll("\n", "\n> "));
  lines.push("", "Violação explícita gera achado major e impede aprovação. Evidência insuficiente permanece visível, sem nota de conformidade ou correção paga automática. Regras não aplicáveis não contam como obedecidas.", "<!-- harness:adr-results:end -->");
  const generated = lines.join("\n");
  const existing = existsSync(review) ? readFileSync(review, "utf8") : "";
  const section = /<!-- harness:adr-results:start -->[\s\S]*?<!-- harness:adr-results:end -->/;
  writeFileSync(review, section.test(existing) ? existing.replace(section, () => generated) : generated + "\n\n## Anotações humanas\n\n" + existing, { mode: 0o600 });
}
