export type CurrentJudgeFact = {
  id: string; revision: string; gatesPassed: boolean;
  gates: { command: string; code: number | null; timedOut: boolean }[];
  testAmendmentApproval?: unknown;
};

/** Keep historical requests separate from facts verified on the current revision. */
export function currentJudgeContext(facts: CurrentJudgeFact[], feedback?: string) {
  return [
    "FATOS ATUAIS DA REVISÃO (fonte autoritativa para o estado dos gates):",
    JSON.stringify(facts),
    "Cada resultado acima pertence ao commit revision indicado. code=0 e timedOut=false significam gate aprovado. Logs de testes negativos podem conter PERMISSION_DENIED/error com término aprovado; não converta esse stderr em reprovação do gate. Gates aprovados não provam todos os critérios funcionais: mantenha os achados de código ou cobertura que tiverem evidência verificável.",
    "A autorização de alterações de testes refere-se somente aos bytes registrados; não é aprovação de funcionalidade. Confira os testes e preserve achados procedentes.",
    ...(feedback ? ["HISTÓRICO / DIRECIONAMENTO ORIGINAL — não representa o estado atual dos gates. Afirmações sobre falhas neste texto descrevem o contexto em que o pedido foi escrito; verifique se foram resolvidas usando os fatos atuais e os arquivos do commit:", feedback, "FIM DO HISTÓRICO. Julgue o commit e os gates atuais; não repita uma falha histórica sem evidência de que continua presente."] : []),
  ].join("\n");
}
