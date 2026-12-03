import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { eligibleEvaluationGuidance, needsVisualEvaluation } from "./evaluation-mode.js";

type CandidateState = { id: string; revision: string; gatesPassed: boolean };
type SavedComparison = { candidates: CandidateState[]; result: { eligible: string[]; assessments: unknown[] } };

/** Explain a saved outcome without treating local test success as review approval. */
export function revisionOutcome(directory: string, taskId: string, candidateId?: string, current?: CandidateState[]) {
  const comparisonFile = path.join(directory, "tasks", taskId, "comparison.json");
  const request = `yarn harness revise ${taskId} ${candidateId ?? "A"} --check`;
  const feedback = `avaliacao-${taskId}.md`;
  if (!existsSync(comparisonFile)) return `Ainda não há uma comparação concluída para esta tarefa.\n\n🤖 Próximo passo do agente orquestrador: concluir os julgamentos antes da avaliação manual ou do aceite.\n\n👤 Opcional, para consultar o pedido sem chamar modelos:\n${request}`;
  const saved = JSON.parse(readFileSync(comparisonFile, "utf8")) as SavedComparison;
  const candidates = current ?? saved.candidates;
  if (candidates.some(candidate => !saved.candidates.some(previous => previous.id === candidate.id && previous.revision === candidate.revision && previous.gatesPassed === candidate.gatesPassed))) return `As verificações locais refletem um estado diferente daquele que os julgadores avaliaram. Os pareceres anteriores foram preservados; a nova versão precisa ser reavaliada antes do aceite.\n\n🤖 O agente orquestrador deve conferir a mudança e preparar o direcionamento em ${feedback}.\n\n👤 Depois dessa preparação, confira o custo da nova revisão:\n${request}`;
  const eligible = saved.result.eligible.filter(id => candidates.some(candidate => candidate.id === id && candidate.gatesPassed));
  if (eligible.length) return eligibleEvaluationGuidance(taskId, eligible);
  const statuses = candidates.map(candidate => `${candidate.id}: verificações locais ${candidate.gatesPassed ? "aprovadas" : "reprovadas"}`).join("; ");
  const reason = saved.result.assessments.length ? "Os julgamentos salvos reprovaram a entrega. Passar nos testes locais e passar na avaliação dos julgadores são etapas diferentes." : "As verificações locais ainda impedem que a tarefa siga para os julgadores.";
  return `${statuses}. ${reason}\n\n🤖 Próximo passo do agente orquestrador: conferir os achados, separar os problemas procedentes e definir a correção necessária. A tarefa continua bloqueada para aceite; ${needsVisualEvaluation(taskId) ? "ainda não chegou à avaliação manual da funcionalidade" : "não há interface nova para avaliar nesta tarefa"}. Esta execução do harness terminou e aguarda essa análise técnica. Nenhuma ação humana é necessária agora.`;
}
