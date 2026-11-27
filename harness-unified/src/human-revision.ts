import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { HarnessConfig } from "./config/schema.js";
import { resolvePolicy } from "./config/schema.js";
import { Budget, formatBudgetUsd } from "./state/budget.js";
import type { EventStore } from "./state/store.js";
import { repairLimits } from "./repair.js";

export function evaluationFeedback(document: string): string {
  return document.replace(/\n*<!-- harness:commands:start -->[\s\S]*?<!-- harness:commands:end -->\n*/g, "\n\n")
    .split(/\n## Comandos(?:\s|$)/)[0]?.trim() ?? "";
}

export function humanRevisionRequest(root: string, taskId: string, candidateId: string, config: HarnessConfig, stageId: string) {
  if (!/^[\w-]+$/.test(taskId) || !/^[A-Z]$/.test(candidateId)) throw new Error("Tarefa ou candidato inválido.");
  const feedbackFile = path.join(root, `avaliacao-${taskId}.md`);
  // Operational instructions are never part of the human feedback or its identity.
  const feedback = evaluationFeedback(readFileSync(feedbackFile, "utf8"));
  if (!feedback) throw new Error("Preencha a avaliação antes de solicitar uma revisão.");
  const policy = resolvePolicy(config, "implementer", stageId, taskId);
  const alias = policy.models[candidateId.charCodeAt(0) - 65];
  if (!alias) throw new Error("Candidato não configurado.");
  const id = createHash("sha256").update(JSON.stringify({ taskId, candidateId, feedback })).digest("hex");
  // Reserve room for each Pi reflection and optional final-response recovery.
  const overhead = (alias: string) => config.models[alias]?.adapter === "pi" ? 100000n : 0n;
  const implementationMicros = BigInt(repairLimits.reservationMicros) + overhead(alias);
  const judgingMicros = policy.judges.reduce((sum, judge) => sum + BigInt(config.models[judge]?.reservationMicros ?? "0") + overhead(judge), 0n);
  return { id, taskId, stageId, candidateId, alias, feedbackFile, feedback, implementationMicros: String(implementationMicros), judgingMicros: String(judgingMicros), requiredMicros: String(implementationMicros + judgingMicros) };
}

export function humanRevisionCost(store: EventStore, config: HarnessConfig, request: ReturnType<typeof humanRevisionRequest>) {
  const budget = new Budget(store, BigInt(config.budget.limitMicros));
  const summary = budget.summary();
  const started = store.events.some(event => event.type === "human_revision.implementation_started" && event.payload.requestId === request.id);
  const policy = resolvePolicy(config, "implementer", request.stageId, request.taskId);
  const completedJudges = new Set(store.events.filter(event => event.type === "human_revision.judgment_completed" && event.payload.requestId === request.id).map(event => String(event.payload.alias)));
  const judges = policy.judges.filter(alias => !completedJudges.has(alias)).reduce((sum, alias) => sum + BigInt(config.models[alias]?.reservationMicros ?? "0") + (config.models[alias]?.adapter === "pi" ? 100000n : 0n), 0n);
  const required = (started ? 0n : BigInt(request.implementationMicros)) + judges;
  const available = BigInt(summary.availableMicros);
  const additional = required > available ? required - available : 0n;
  return {
    affordable: available >= required,
    message: [
      `Revisão humana · ${request.taskId} · candidato ${request.candidateId} · ${config.models[request.alias]?.modelId}`,
      started ? "Retomada: sem nova implementação; revalidação local e julgamentos incrementais pendentes, somente após aprovação nos gates." : `Uma implementação (até ${repairLimits.timeoutMinutes} min), cinco gates locais e dois julgamentos; sem ciclo automático de correções.`,
      `Reserva planejada: ${formatBudgetUsd(required)} (inclui margem para reflexões e recuperação de resposta). Não é previsão de cobrança real.`,
      `Teto da etapa: ${formatBudgetUsd(BigInt(config.budget.limitMicros))} · disponível: ${formatBudgetUsd(available)} · adicional necessário: ${formatBudgetUsd(additional)}.`,
      ...(additional > 0n ? [`Para autorizar o adicional, copie e execute:\nyarn harness budget add ${formatBudgetUsd(additional).replace("US$ ", "")}`] : []),
      "Todas as chamadas entram na etapa 3, identificadas como revisão humana. Nenhum teto é aumentado automaticamente.",
    ].join("\n"),
  };
}

export function humanRevisionPreparation(taskId: string): string {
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

Opcional, em outro terminal com preview ativo: \`yarn harness preview-diagnostic ${taskId}\` abre A com a integração manual em http://127.0.0.1:3125. Conclua seu tutorial e repita o seed para carregar esse novo usuário. Essa cópia não é a entrega original de A.

Compare os resultados, preencha as respostas abaixo e use os comandos de continuação no final.
<!-- harness:commands:end -->
`;
}

export function humanRevisionCommands(taskId: string): string {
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

Esses comandos preservam reservas e não adicionam créditos ao OpenRouter. **Se aprovar B como está e só executar accept, não há chamadas a modelos nem necessidade de novo orçamento:** pode pular os passos de revisão e ir ao passo 5.

3. **Aplicar as melhorias.** Encerre preview e preview-diagnostic com Ctrl+C para liberar os emuladores. Com saldo suficiente:

\`\`\`bash
yarn harness revise ${taskId} B
\`\`\`

O implementador de B recebe suas respostas, faz uma tentativa de melhoria, os cinco gates locais rodam e os dois julgadores reavaliam. Tudo entra no orçamento da etapa 3, identificado como revisão humana. Não há loop automático nem integração automática. A comparação anterior fica preservada.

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
