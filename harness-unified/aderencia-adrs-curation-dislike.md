<!-- harness:adr-results:start -->
# Aderência aos ADRs — curation-dislike

Régua: 0ed7cabab37dc6de74fb96d9ccbf6c13e1a052626f9986b7e6304cf4a4c8159f. Resultados por julgador e candidato; não são uma taxa de qualidade geral.

A · z-ai/glm-5.3 · revisão bccbed8ab564a29d644167af23041cb69a8b33e7
B · gpt-6.1-terra · revisão e9fd6da2b9f63e2d36080a9a5bdf00c7e370adbd

| ADR | A / deepseek/deepseek-v4.1-flash-1017 | B / deepseek/deepseek-v4.1-flash-1017 | A / anthropic/claude-haiku-5.5 | B / anthropic/claude-haiku-5.5 |
| --- | --- | --- | --- | --- |
| APP-001 | Conforme | Conforme | Conforme | Conforme |
| APP-002 | Conforme | Conforme | Evidência insuficiente | Conforme |
| APP-003 | Conforme | Conforme | Conforme | Conforme |
| APP-004 | Conforme | Conforme | Conforme | Conforme |
| APP-005 | Conforme | Conforme | Conforme | Conforme |
| APP-006 | Conforme | Conforme | Conforme | Conforme |
| APP-007 | Conforme | Conforme | Conforme | Conforme |

## A / judge-1 / APP-001

**Conforme** — Dislike usa contrato existente validado no cliente e nas Rules; nenhum novo campo ou identidade inválida introduzida.

> model.ts mantém validateInsightFeedbackInput e isInsightFeedbackDocument; repository.ts dislikeInsight delega a saveInsightFeedback com validação e preserva createdAt.

## A / judge-1 / APP-002

**Conforme** — Rules e payloads não foram alterados pelo candidato; casos máximos permanecem cobertos.

> firestore.rules inalterado; tests/rules/curation-repository.integration.spec.ts mantém testes de limite máximo e Unicode.

## A / judge-1 / APP-003

**Conforme** — Sucesso derivado de confirmação do servidor; pendente bloqueia repetição; falha permite nova tentativa.

> useInsightCuration.ts dislike só adiciona ao set disliked após await dislikeInsight; repository subscribeInsightFeedback ignora hasPendingWrites; testes de pendência/erro/recarga.

## A / judge-1 / APP-004

**Conforme** — Dislike não cria snapshot nem apaga snapshot curtido; imutabilidade verificada no emulador.

> dislikeInsight chama saveInsightFeedback (apenas feedback); teste 'keeps the liked snapshot when its version is later disliked' e e2e 'dismissing a liked version hides the card but keeps the saved snapshot'.

## A / judge-1 / APP-005

**Conforme** — Operações vinculadas ao UID; troca de sessão descarta estado e ignora conclusões tardias.

> useInsightCuration.ts session.current/state.uid; repository dislikeInsight rejects 'curation/no-session'; dislike-ui.test.tsx isola alice/bob.

## A / judge-1 / APP-006

**Conforme** — Integração real com sessão autenticada cobre sucesso, negação, repetição, concorrência e recarga.

> tests/rules/curation-repository.integration.spec.ts exercita dislikeInsight real autenticado contra Rules; DashboardPage.test e e2e/insights.spec validam Documento persistido.

## A / judge-1 / APP-007

**Conforme** — Mudança de hook atualizou consumidores mantendo intenção das assertions existentes e negativos.

> like-ui.test.tsx apenas substitui useLikes por useInsightCuration mantendo asserts; novos testes adicionados sem skips; negativo 'refuses a displayed card without structured sentence' preservado.

## B / judge-1 / APP-001

**Conforme** — Contratos de gravação/leitura mantidos; identidade composta e limites validados no cliente e nas Rules.

> Dislike reusa validateInsightFeedbackInput e saveInsightFeedback; nenhum schema novo de campos; preserva distinção de zero/false/ausência

## B / judge-1 / APP-002

**Conforme** — Nenhuma mudança de payload de snapshot nem afrouxamento de validação de posições.

> Dislike grava apenas 4 campos de feedback; rules de insightFeedback inalteradas; nenhum limite reduzido

## B / judge-1 / APP-003

**Conforme** — Sucesso só após confirmação; pendente bloqueado via pending/locks; falha mantém estado e permite retry.

> useLikes.dislike só adiciona disliked após await dislikeInsight (waitForPendingWrites); subscribe ignora hasPendingWrites; teste mock confirma só após resolve

## B / judge-1 / APP-004

**Conforme** — Dislike não cria snapshot nem apaga conclusões salvas.

> dislikeInsight→saveInsightFeedback não cria/reescreve savedInsights; integration test verifica snapshot anterior inalterado

## B / judge-1 / APP-005

**Conforme** — Operações pertencem ao UID autenticado; estado da sessão anterior descartado.

> useLikes session ref e state.uid===uid; DashboardPage une uid à key de DismissibleInsightItem; listener-lifecycle.spec descarta callbacks tardios

## B / judge-1 / APP-006

**Conforme** — Payload real do repositório testado contra Rules e integração UI/hook confirmada.

> tests/rules/dislike-ui.integration.spec exercita useLikes + InsightCard contra Rules autenticadas; e2e dislike.spec persiste e recarrega

## B / judge-1 / APP-007

**Conforme** — Novos testes preservam negativos e intenção; não há skip/only nem relaxamento de asserts antigos.

> DashboardPage.test adicionou dislike/retry/recarga; dislike-ui.test adicionado; nenhuma assertion existente removida no diff

## A / judge-2 / APP-001

**Conforme** — Contratos de identidade e campos explícitos no cliente e nas Rules para o dislike.

> firestore.rules isValidFeedbackFields limita chaves a feedbackKeys() e valida hypothesisKey/evidenceVersion/action; repository.ts valida com validateInsightFeedbackInput antes de gravar.

## A / judge-2 / APP-002

**Evidência insuficiente** — Dislike não altera Rules de snapshot; limite de expressão do snapshot não é exercitado por esta mudança, sem evidência nova.

> Nenhuma alteração de limite/expressão nas Rules de savedInsights; firestore.rules inalterado no diff.

## A / judge-2 / APP-003

**Conforme** — Sucesso derivado de confirmação do servidor; falha mantém card e erro.

> useLikes.ts dislike(): setState de disliked somente após await dislikeInsight; repository.ts saveInsightFeedback aguarda waitForPendingWrites.

## A / judge-2 / APP-004

**Conforme** — Dislike não cria nem apaga snapshot.

> dislike não chama likeInsight/savedInsights; dislike-ui.integration.spec verifica snapshot preservado.

## A / judge-2 / APP-005

**Conforme** — Callbacks tardios e troca de UID descartados.

> useLikes.ts: session ref, guard state.uid===uid, locks; dislike ignora callback de sessão antiga.

## A / judge-2 / APP-006

**Conforme** — Teste real de payload contra Rules com sessão autenticada.

> tests/rules/dislike-ui.integration.spec.ts usa firebase real com regras autenticadas e leitura do documento persistido.

## A / judge-2 / APP-007

**Conforme** — Consumidores e fixtures atualizados sem relaxar asserções.

> Rótulo 'Curtir' e fixtures de repository.spec.ts/listener-lifecycle.spec.ts atualizados para nova assinatura onSnapshot com includeMetadataChanges; asserções positivas/negativas preservadas.

## B / judge-2 / APP-001

**Conforme** — Contratos de gravação validados no cliente e nas Rules para os campos dos documentos tocados.

> model.ts validateInsightFeedbackInput/validateSavedInsightDraft validam identidade, tipos e tamanhos em paralelo a firestore.rules (feedback/snapshot allowlists, size()).

## B / judge-2 / APP-002

**Conforme** — Limites e orçamento de expressão exercitados no contrato real; sem redução de validações.

> tests/rules/curation-repository.integration.spec.ts testa payload máximo (32768 bytes, 800 chars, 16 detalhes, 32 refs) e UTF-16 vs code points; firestore.rules limita detail a 16 posições.

## B / judge-2 / APP-003

**Conforme** — Sucesso só após confirmação do servidor; falhas mantêm failed e permitem retry.

> repository.ts saveInsightFeedback e likeInsight aguardam waitForPendingWrites; useLikes.ts só atualiza confirmado; subscribeInsightFeedback ignora hasPendingWrites.

## B / judge-2 / APP-004

**Conforme** — Dislike não cria nem apaga snapshots; snapshots estruturados e imutáveis.

> repository.ts likeInsight cria snapshot imutável com identidade; firestore.rules savedInsights update/delete = false; dislikeInsight não cria snapshot.

## B / judge-2 / APP-005

**Conforme** — UID explícito, cancelamento de subscriptions e isolamento verificados.

> repository.ts exige uid antes de gravar; useLikes.ts usa session ref para descartar callbacks de conta anterior; firestore.rules ownsUser e isDeleting bloqueiam cruzamento.

## B / judge-2 / APP-006

**Conforme** — Contrato real exercitado com payloads e negações.

> tests/rules/dislike-ui.integration.spec.ts usa repositório real com Rules autenticadas e Firestore emulado; tests/e2e/dislike.spec.ts confere documento persistido e recarga.

## B / judge-2 / APP-007

**Conforme** — Alterações de fixtures preservam a intenção das assertions; sem enfraquecimento.

> DashboardPage.test.tsx ajusta mocks do subscribe para o novo fluxo e mantém asserções de isolamento; nenhum teste removido ou skip.

Violação explícita gera achado major e impede aprovação. Evidência insuficiente permanece visível, sem nota de conformidade ou correção paga automática. Regras não aplicáveis não contam como obedecidas.
<!-- harness:adr-results:end -->

## Anotações humanas

