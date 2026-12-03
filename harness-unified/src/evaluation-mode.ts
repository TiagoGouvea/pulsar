/** Presentation policy only; do not change pinned task criteria or verdicts. */
export function needsVisualEvaluation(taskId: string): boolean {
  return taskId !== "curation-storage";
}

export function eligibleEvaluationGuidance(taskId: string, eligible: string[]): string {
  if (!needsVisualEvaluation(taskId)) return `Validação técnica concluída para ${eligible.join(", ")}. Esta tarefa não entrega interface nova e não exige teste visual.\n\n🤖 Próximo passo do agente orquestrador: analisar código, gates, evidências e pareceres e recomendar o candidato para aceite. Esta execução terminou; nenhum agente foi iniciado automaticamente.\n\n👤 Aguarde a recomendação técnica. Depois dela, você decide se autoriza a integração; não precisa avaliar código ou testar telas agora.`;
  return `Os candidatos ${eligible.join(", ")} passaram nas verificações exigidas e estão liberados para sua avaliação manual.\n\n👤 Próximo passo: teste o resultado e registre sua decisão em avaliacao-${taskId}.md; a integração depende do seu aceite.\n\n👤 Para abrir as versões:\nyarn harness preview ${taskId}`;
}
