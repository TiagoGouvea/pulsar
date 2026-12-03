import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { HarnessConfig } from "./config/schema.js";
import { resolvePolicy } from "./config/schema.js";
import { Budget, formatBudgetUsd } from "./state/budget.js";
import type { EventStore } from "./state/store.js";
import { correctionLimits } from "./repair.js";
import { needsVisualEvaluation } from "./evaluation-mode.js";

export function evaluationFeedback(document: string): string {
  return document.replace(/\n*<!-- harness:commands:start -->[\s\S]*?<!-- harness:commands:end -->\n*/g, "\n\n")
    .split(/\n## Comandos(?:\s|$)/)[0]?.trim() ?? "";
}

export function humanRevisionRequest(root: string, taskId: string, candidateId: string, config: HarnessConfig, stageId: string, manualRevision?: string) {
  if (!/^[\w-]+$/.test(taskId) || !/^[A-Z]$/.test(candidateId)) throw new Error("Tarefa ou candidato inválido.");
  if (manualRevision !== undefined && !/^[a-f0-9]{40}$/.test(manualRevision)) throw new Error("Revisão manual exige um commit Git completo.");
  const mode = manualRevision ? "manual" : "model";
  const feedbackFile = path.join(root, manualRevision ? `revisao-manual-${taskId}-${candidateId}.md` : `avaliacao-${taskId}.md`);
  // Operational instructions are never part of the human feedback or its identity.
  const feedback = evaluationFeedback(readFileSync(feedbackFile, "utf8"));
  if (!feedback) throw new Error("Preencha a avaliação antes de solicitar uma revisão.");
  const policy = resolvePolicy(config, "implementer", stageId, taskId);
  const alias = policy.models[candidateId.charCodeAt(0) - 65];
  if (!alias) throw new Error("Candidato não configurado.");
  const id = createHash("sha256").update(JSON.stringify({ taskId, candidateId, feedback, ...(manualRevision ? { manualRevision } : {}) })).digest("hex");
  const previousFile = path.join(root, ".harness/runs", stageId, "tasks", taskId, "human-revisions", id, "request.json");
  const previous = existsSync(previousFile) ? JSON.parse(readFileSync(previousFile, "utf8")) as { judgeContextVersion?: number } : undefined;
  const judgeContextVersion = previous && previous.judgeContextVersion !== 2 ? 1 : 2;
  // Reserve room for each Pi reflection and optional final-response recovery.
  const overhead = (alias: string) => config.models[alias]?.adapter === "pi" ? 100000n : 0n;
  const limits = correctionLimits(config, alias, "human-revision");
  const implementationMicros = manualRevision ? 0n : BigInt(limits.reservationMicros) + overhead(alias);
  const judgingMicros = policy.judges.reduce((sum, judge) => sum + BigInt(config.models[judge]?.reservationMicros ?? "0") + overhead(judge), 0n);
  return { id, taskId, stageId, candidateId, alias, mode, manualRevision, judgeContextVersion, feedbackFile, feedback, limits, implementationMicros: String(implementationMicros), judgingMicros: String(judgingMicros), requiredMicros: String(implementationMicros + judgingMicros) };
}

export function humanRevisionCost(store: EventStore, config: HarnessConfig, request: ReturnType<typeof humanRevisionRequest>) {
  const budget = new Budget(store, BigInt(config.budget.limitMicros));
  const summary = budget.summary();
  const completed = store.events.some(event => event.type === "human_revision.completed" && event.payload.requestId === request.id);
  const started = store.events.some(event => event.type === "human_revision.implementation_started" && event.payload.requestId === request.id);
  const policy = resolvePolicy(config, "implementer", request.stageId, request.taskId);
  const completedJudges = new Set(store.events.filter(event => event.type === "human_revision.judgment_completed" && event.payload.requestId === request.id).map(event => String(event.payload.alias)));
  const judges = policy.judges.filter(alias => !completedJudges.has(alias)).reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0") + (config.models[alias]?.adapter === "pi" ? 100000n : 0n), 0n);
  const required = (started ? 0n : BigInt(request.implementationMicros)) + judges;
  const available = BigInt(summary.availableMicros);
  const additional = required > available ? required - available : 0n;
  const command = `yarn harness ${request.mode === "manual" ? "review" : "revise"} ${request.taskId} ${request.candidateId}`;
  return {
    completed,
    affordable: available >= required,
    requiredMicros: String(required),
    additionalMicros: String(additional),
    nextStep: additional > 0n
      ? `👤 Consulta encerrada. Nenhum modelo foi chamado e nenhuma reserva foi criada. O saldo ainda não cobre a revisão. Se decidir autorizar o adicional indicado acima, execute o comando budget add apresentado e depois confira novamente:\n${command} --check`
      : `👤 Consulta encerrada. Nenhum modelo foi chamado e nenhuma reserva foi criada. O saldo cobre a reserva de até ${formatBudgetUsd(required)}. Encerre os previews com Ctrl+C para liberar os emuladores. Para ${request.mode === "manual" ? "revalidar a correção manual e concluir os julgamentos pendentes" : started ? "continuar a revisão salva, sem repetir a implementação" : `aplicar suas observações com o implementador de ${request.candidateId} e depois executar as verificações e os dois julgamentos`}, execute:\n${command}`,
    message: [
      request.mode === "manual" ? `Reavaliação de correção manual · ${request.taskId} · candidato ${request.candidateId} · sem implementador` : `Revisão humana · ${request.taskId} · candidato ${request.candidateId} · ${config.models[request.alias]?.modelId}`,
      request.mode === "manual" ? "Somente gates locais e julgadores pendentes. Nenhuma implementação por modelo será iniciada." : started ? "Retomada: sem nova implementação; revalidação local e julgamentos incrementais pendentes, somente após aprovação nos gates." : `Uma implementação (até ${request.limits.timeoutMinutes} min), gates locais e dois julgamentos; sem ciclo automático de correções.`,
      `Reserva planejada: ${formatBudgetUsd(required)} (inclui margem para reflexões e recuperação de resposta). Não é previsão de cobrança real.`,
      `Teto da etapa: ${formatBudgetUsd(BigInt(config.budget.limitMicros))} · disponível: ${formatBudgetUsd(available)} · adicional necessário: ${formatBudgetUsd(additional)}.`,
      ...(additional > 0n ? [`Para autorizar o adicional, copie e execute:\nyarn harness budget add ${formatBudgetUsd(additional).replace("US$ ", "")}`] : []),
      `Todas as chamadas entram na etapa ${request.stageId}, identificadas como revisão humana. Nenhum teto é aumentado automaticamente.`,
    ].join("\n"),
  };
}

export function humanRevisionPreparation(taskId: string): string {
  if (!needsVisualEvaluation(taskId)) return `<!-- harness:commands:start -->
## Revisão técnica, sem avaliação visual

Esta tarefa não entrega interface nova. O agente orquestrador analisa código, gates, evidências e pareceres. O humano decide sobre a integração após a recomendação técnica.

Consulta local opcional, sem modelos:

\`\`\`sh
yarn harness status
yarn harness costs
\`\`\`
<!-- harness:commands:end -->
`;
  return `<!-- harness:commands:start -->
## Comandos para preparar a avaliação

Execute na pasta harness-unified. Estes comandos são locais e não chamam modelos.

Terminal 1 — conferir e abrir os candidatos:

\`\`\`bash
nvm use
yarn harness validate
yarn harness preview ${taskId}
\`\`\`

Abra B em http://127.0.0.1:3123 e A em http://127.0.0.1:3124. Conclua “Começar agora” e o tutorial em cada versão.

Terminal 2 — carregar ou atualizar o histórico fictício para os usuários locais:

\`\`\`bash
nvm use
yarn harness demo-seed --all-local-users
\`\`\`

${taskId === "statistics" ? "Opcional: yarn harness preview-diagnostic statistics abre a cópia manual histórica de A em http://127.0.0.1:3125; ela não é a entrega original." : ""}

Compare os resultados, preencha as respostas abaixo e use os comandos de continuação no final.
<!-- harness:commands:end -->
`;
}

export function humanRevisionCommands(taskId: string, stageId = "3-insights"): string {
  if (!needsVisualEvaluation(taskId)) return `<!-- harness:commands:start -->
## Continuação após a recomendação técnica

O agente deve analisar os achados antes de recomendar aceite ou outra correção. Não é necessário abrir previews ou testar telas nesta tarefa. Nenhuma revisão paga deve ser iniciada sem direcionamento explícito.

Somente depois da recomendação técnica e da decisão do operador, integrar o candidato escolhido (exemplo A):

\`\`\`sh
yarn harness accept ${taskId} A
\`\`\`

O aceite não chama modelos. Se houver bloqueios, a análise e a preparação da correção cabem ao agente orquestrador; o operador autoriza a execução produtiva.
<!-- harness:commands:end -->
`;
  return `<!-- harness:commands:start -->
## Comandos para CONTINUAR após responder

Os exemplos usam B; substitua por A se escolher esse candidato. Não execute todos os blocos em sequência sem avaliar o resultado.

1. **Conferir se falta orçamento**, sem chamadas pagas:

\`\`\`bash
yarn harness revise ${taskId} B --check
\`\`\`

Leia a linha **adicional necessário**:

- **US$ 0.00:** o saldo basta; não aumente o teto.
- **Maior que zero:** falta esse valor para reservar a revisão. Só continue se quiser autorizar esse gasto adicional.

Quando faltar saldo, o próprio --check imprime o comando budget add com o valor exato para copiar; nada é aumentado automaticamente.

A reserva planejada inclui implementação e dois julgamentos; não é previsão da cobrança real. Não use valores antigos deste documento para decidir: o comando calcula com os registros atuais.

2. **Aumentar somente se faltar e você autorizar.** Para somar o valor indicado ao teto, use o comando abaixo trocando VALOR pelo adicional necessário, em dólares:

\`\`\`bash
yarn harness budget add VALOR
\`\`\`

Exemplo: se faltar US$ 0.20, use \`yarn harness budget add 0.20\`. Para definir um teto TOTAL, use \`yarn harness budget set VALOR\`. Depois repita o \`--check\` do passo 1 e confira se o adicional necessário ficou em zero.

Esses comandos preservam reservas e não adicionam créditos aos provedores. **Se aprovar B como está e só executar accept, não há chamadas a modelos nem necessidade de novo orçamento:** pode pular os passos de revisão e ir ao passo 5.

3. **Aplicar as melhorias.** Encerre preview e preview-diagnostic com Ctrl+C para liberar os emuladores. Com saldo suficiente:

\`\`\`bash
yarn harness revise ${taskId} B
\`\`\`

O implementador de B recebe suas respostas, faz uma tentativa de melhoria, os cinco gates locais rodam e os dois julgadores reavaliam. Tudo entra no orçamento da etapa ${stageId}, identificado como revisão humana. Não há loop automático nem integração automática. A comparação anterior fica preservada.

Se algum gate falhar, nenhum julgador é chamado. Alterações intencionais de assertions exigem revisão do diff e aprovação explícita do operador com \`yarn harness approve-tests ${taskId} B <revisão Git completa>\`; essa aprovação é local e restrita aos hashes exatos dos testes.

Se a chamada do julgador concluiu e houve erro ao ler o JSON, use \`yarn harness revise ${taskId} B --recover-only\`: recuperação local de respostas já pagas, sem novas chamadas ou reservas.

Se interromper, repita o mesmo comando com as respostas intactas. O harness valida o parcial e reutiliza julgamentos já concluídos, sem repetir a implementação iniciada. Para outra tentativa após concluir, atualize suas respostas e solicite revise novamente.

4. **Testar o resultado.** Reabra \`yarn harness preview ${taskId}\` e use B na porta 3123. Se necessário, repita o seed em outro terminal, conforme o começo deste documento. Confira se os insights ficaram simples e os detalhes técnicos opcionais.

5. **Somente após sua aprovação**, integre B:

\`\`\`bash
yarn harness accept ${taskId} B
\`\`\`

accept integra e faz commit da aplicação; não aplica feedback. Revisão incompleta ou candidato inelegível bloqueiam o aceite.

6. **Após o aceite**, para iniciar a próxima tarefa (com orçamento disponível):

\`\`\`bash
yarn harness run
\`\`\`

Outros comandos disponíveis:

| Comando | Uso |
| --- | --- |
| \`yarn harness status\` | Consultar o estado local. |
| \`yarn harness costs\` | Consultar os valores de orçamento registrados. |
| \`yarn harness resume ${taskId}\` | Retomar a implementação/comparação original; não aplica comentários humanos. Nesta revisão, use revise. |
| \`yarn harness help\` | Listar comandos. |
| \`yarn harness simulate\` | Simular o protocolo, sem implementar recursos. |
| \`yarn harness import <state.json>\` | Importar histórico de preparação; não é necessário para esta avaliação. |

Os comandos operacionais do começo e do fim não são enviados ao modelo como feedback.
<!-- harness:commands:end -->
`;
}
