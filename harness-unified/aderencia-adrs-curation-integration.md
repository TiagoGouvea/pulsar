<!-- harness:adr-results:start -->
# Aderência aos ADRs — curation-integration

Régua: 0ed7cabab37dc6de74fb96d9ccbf6c13e1a052626f9986b7e6304cf4a4c8159f. Resultados por julgador e candidato; não são uma taxa de qualidade geral.

A · z-ai/glm-5.3 · revisão 2ab7e347289edc9730510948bab1317cb46802ff
B · gpt-6.1-terra · revisão 75fc608c86e101376a865022aefa88f075f6a9a9

| ADR | A / deepseek/deepseek-v4.1-flash-1017 | B / deepseek/deepseek-v4.1-flash-1017 | A / anthropic/claude-haiku-5.5 | B / anthropic/claude-haiku-5.5 |
| --- | --- | --- | --- | --- |
| APP-001 | Conforme | Conforme | Conforme | Conforme |
| APP-002 | Conforme | Conforme | Evidência insuficiente | Evidência insuficiente |
| APP-003 | Conforme | Conforme | Conforme | Conforme |
| APP-004 | Conforme | Conforme | Conforme | Conforme |
| APP-005 | Conforme | Conforme | Conforme | Conforme |
| APP-006 | Conforme | Conforme | Conforme | Conforme |
| APP-007 | Conforme | Conforme | Conforme | Conforme |

## B / judge-1 / APP-001

**Conforme** — Contratos de cliente e Rules exercitados com dados persistidos reais; tipos e identidade conferidos.

> model.ts guards; firestore.rules; teste confere saved.fields.sampleSize, indicatorIds e evidenceJson; Rules inalteradas.

## B / judge-1 / APP-002

**Conforme** — Payload máximo e fronteiras Unicode aprovados nos gates.

> Gate test code=0 inclui curation-repository.integration.spec.ts com limites máximos/Unicode; Rules inalteradas.

## B / judge-1 / APP-003

**Conforme** — Sucesso só após confirmação; pendentes ignorados no listener.

> repository.ts waitForPendingWrites e filtro hasPendingWrites; identifiersigned test via UI aria-pressed e persistência lida após clique.

## B / judge-1 / APP-004

**Conforme** — Snapshot atômico com template/evidência, imutável, dislike não cria snapshot.

> Teste verifica snapshot estruturado imutável após exclusão de entries; dislikes não criam savedInsights (toEqual([])).

## B / judge-1 / APP-005

**Conforme** — Isolamento por UID comprovado com tokens reais das sessões; anônimo autenticado respeitado.

> Dois contextos separados; leituras cruzadas com idToken retornam 403 nos dois sentidos; coleções do outro usuário vazias.

## B / judge-1 / APP-006

**Conforme** — Contrato real do repositório contra Rules exercitado com sessão autenticada; identificação do documento persistido conferida.

> curation-integration.spec.ts lê e tenta acesso cruzado com idToken das sessões (403), exercita repositório real via UI; curation-repository.integration.spec.ts segue aprovado no gate test.

## B / judge-1 / APP-007

**Conforme** — Sem remoção/relaxamento de assertions existentes; intenção preservada.

> Nenhum teste existente alterado; novo spec adicionado; seletores de acessibilidade corrigidos no próprio teste novo.

## A / judge-1 / APP-001

**Conforme** — Contratos de cliente e Rules exercitados contra payload real; zero/false/ausência preservados pela base inalterada e cobertos por testes de regras aprovados.

> src/features/curation/model.ts (validateSavedInsightDraft, isValidEvidenceJson, validIndicatorIds) e firestore.rules exercitados; teste confere `sampleSize`, `indicatorIds=[exe,ene]`, `period.from/to` e `evidenceVersion` no documento persistido.

## A / judge-1 / APP-002

**Conforme** — Payload máximo aceito e fronteiras exercitadas; nenhuma redução de limite ou remoção de validação introduzida nesta revisão.

> Gate test code=0 inclui tests/rules/curation-repository.integration.spec.ts (32 referências, evidenceJson 32768, template 800, Unicode); novo E2E acrescenta limite 32/33 sem alterar Rules.

## A / judge-1 / APP-003

**Conforme** — Sucesso apenas após confirmação do servidor; listener distingue pendentes; falha mantém estado e permite nova tentativa (coberto no repository.spec existente).

> src/features/curation/repository.ts usa runTransaction + waitForPendingWrites; useLikes.ts marca `aria-pressed` só após resolver; subscribeInsightFeedback ignora snapshot com `hasPendingWrites`. E2E confirma aria-pressed após clique e persiste após reload.

## A / judge-1 / APP-004

**Conforme** — Snapshot atômico e imutável verificado após recarga e após ações cruzadas; dislike não cria snapshot nem apaga conclusões.

> E2E confere snapshot estruturado com `type=association`, `hypothesisKey`, `evidenceJson`/`headlineTemplate` (teste 32) e dislike não cria `savedInsights` (A e B); firestore.rules mantêm `allow update, delete: if false`.

## A / judge-1 / APP-005

**Conforme** — Isolamento por UID comprovado com tokens reais das sessões; anônimo autenticado tratado como autenticado; escrita cruzada negada sem estado parcial.

> E2E: dois usuários anônimos autenticados em contextos separados, UIDs distintos; `expectDeniedRead`/`expectDeniedWrite` com idToken de B contra árvore de A retornam 403 PERMISSION_DENIED; coleções de B iniciam vazias.

## A / judge-1 / APP-006

**Conforme** — Integração real do repositório com Rules e identificação do documento conferida; REST com `Bearer owner` apenas como leitura complementar, sem substituir o contrato real.

> curation.spec.ts exercita o repositório real via UI contra Rules emuladas, com sessões autenticadas (`accounts:signUp`), verifica documento persistido e sua identidade; tests/rules/curation-repository.integration.spec.ts permanece no gate test aprovado.

## A / judge-1 / APP-007

**Conforme** — Nenhum teste existente removido, desabilitado ou relaxado; negativos e leituras legadas preservados; intenção das assertions mantida.

> Diff adiciona apenas tests/e2e/curation.spec.ts e docs/IMPLEMENTATION-STATUS-TASK-008.md; nenhuma assertion existente alterada; seletores corrigidos dentro do novo teste.

## B / judge-2 / APP-001

**Conforme** — Sem alteração de contratos; nenhuma violação introduzida.

> Diff não altera model.ts/repository.ts/firestore.rules; contratos existentes mantidos.

## B / judge-2 / APP-002

**Evidência insuficiente** — Sem evidência de que limites máximos de snapshot foram exercitados nesta revisão.

> Diff não toca firestore.rules; gate test registra RESOURCE_EXHAUSTED sem análise de limite de payload.

## B / judge-2 / APP-003

**Conforme** — Confirmação de servidor exercitada, sem nova lógica de UI.

> Cenário E2E aguarda reflexo persistido via REST e reload antes de afirmar sucesso.

## B / judge-2 / APP-004

**Conforme** — Snapshot preservado após alteração dos registros.

> curation-integration.spec.ts confere savedInsights com hypothesisKey, evidenceVersion, indicatorIds, sampleSize e evidenceJson após exclusão de entradas de origem.

## B / judge-2 / APP-005

**Conforme** — Isolamento por UID exercitado no E2E.

> Dois contextos de browser separados; leitura cruzada negada com status 403 nos dois sentidos.

## B / judge-2 / APP-006

**Conforme** — Integração real com emulador.

> E2E usa UI e repositório real; verifica documentos reais via REST e leituras negadas.

## B / judge-2 / APP-007

**Conforme** — Sem enfraquecimento.

> Diff não remove nem altera assertions de testes existentes.

## A / judge-2 / APP-001

**Conforme** — Contratos de gravação e leitura validados no cliente com mesmos limites das Rules.

> src/features/curation/model.ts valida identidade (isValidHypothesisKey, isValidEvidenceVersion), campos e tipos antes da gravação; repository.ts reaplica validateSavedInsightDraft e validateInsightFeedbackInput.

## A / judge-2 / APP-002

**Evidência insuficiente** — Limite máximo exercitado no E2E e no teste de regras, mas o log negativo cita evaluation error sem prova de negação limpa nesta revisão; a alegação de não reprodução não é verificável pelo pacote.

> firestore.rules limita indicatorIds a 32 e evidenceJson a 32768; log do gate test contém 'evaluation error at L674:24 for create' e 'RESOURCE_EXHAUSTED' de listener sem investigação.

## A / judge-2 / APP-003

**Conforme** — Sucesso só é indicado após confirmação do servidor.

> repository.ts aguarda waitForPendingWrites antes de retornar; subscribeInsightFeedback ignora snapshots com hasPendingWrites; E2E confere persistência via REST após reload.

## A / judge-2 / APP-004

**Conforme** — Snapshot imutável e estruturado com identidade hipótese/versão.

> repository.ts likeInsight cria snapshot estruturado (evidenceJson, headlineTemplate, indicatorIds) em transação; dislike não cria snapshot; firestore.rules bloqueia update/delete de savedInsights; E2E confere snapshot após exclusão de entradas.

## A / judge-2 / APP-005

**Conforme** — Isolamento por UID exercitado com sessões autenticadas distintas.

> E2E usa dois browser contexts separados; expectDeniedRead/expectDeniedWrite confirmam 403 PERMISSION_DENIED de B sobre árvore de A; firestore.rules usa ownsUser(uid).

## A / judge-2 / APP-006

**Conforme** — Integração com payload e repositório reais, não mocks.

> tests/e2e/curation.spec.ts usa a UI e o repositório real para criar snapshot e feedback, confirmando documentos reais via REST; tests/rules/curation-repository.integration.spec.ts exercita payload do repositório contra as Rules.

## A / judge-2 / APP-007

**Conforme** — Sem enfraquecimento de testes.

> Diff é aditivo: novo tests/e2e/curation.spec.ts e relatório; nenhuma assertion existente é removida ou relaxada.

Violação explícita gera achado major e impede aprovação. Evidência insuficiente permanece visível, sem nota de conformidade ou correção paga automática. Regras não aplicáveis não contam como obedecidas.
<!-- harness:adr-results:end -->

## Anotações humanas

