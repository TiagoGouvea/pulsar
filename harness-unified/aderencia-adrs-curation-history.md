<!-- harness:adr-results:start -->
# Aderência aos ADRs — curation-history

Régua: 0ed7cabab37dc6de74fb96d9ccbf6c13e1a052626f9986b7e6304cf4a4c8159f. Resultados por julgador e candidato; não são uma taxa de qualidade geral.

A · z-ai/glm-5.3 · revisão 78c54d29d9cd17f02a6bcd6fca95f0ed64edd774
B · gpt-6.1-terra · revisão 4abcbbc6493fe5992ee4168580d24ef2d5fa6cd0

| ADR | A / deepseek/deepseek-v4.1-flash-1017 | B / deepseek/deepseek-v4.1-flash-1017 | A / anthropic/claude-haiku-5.5 | B / anthropic/claude-haiku-5.5 |
| --- | --- | --- | --- | --- |
| APP-001 | Não enviado: gate reprovado | Conforme | Não enviado: gate reprovado | Conforme |
| APP-002 | Não enviado: gate reprovado | Conforme | Não enviado: gate reprovado | Conforme |
| APP-003 | Não enviado: gate reprovado | Conforme | Não enviado: gate reprovado | Conforme |
| APP-004 | Não enviado: gate reprovado | Conforme | Não enviado: gate reprovado | Conforme |
| APP-005 | Não enviado: gate reprovado | Conforme | Não enviado: gate reprovado | Conforme |
| APP-006 | Não enviado: gate reprovado | Conforme | Não enviado: gate reprovado | Conforme |
| APP-007 | Não enviado: gate reprovado | Conforme | Não enviado: gate reprovado | Conforme |

## B / judge-1 / APP-001

**Conforme** — Contratos de identidade, campos e tipos validados no cliente; null/ausência preservados em optional().

> model.ts isValidEvidenceJson adiciona checagem de presentation via isHistoricalPresentation; history.ts isHistoricalPresentation valida tamanho e tipos; repository.ts valida draft antes da gravação.

## B / judge-1 / APP-002

**Conforme** — Limites e unidades exercitados no emulador, sem reduzir limites nem remover validações.

> tests/rules/history-repository.integration.spec.ts: casos exatos em 32768/32769 code units com presentation e Unicode; firestore.rules não alteradas.

## B / judge-1 / APP-003

**Conforme** — Sucesso só após confirmação do servidor; sem alteração que relaxe o contrato.

> repository.likeInsight mantém runTransaction + waitForPendingWrites; subscribeSavedInsights ignora pending writes implicitamente; useLikes mantém locks e pending.

## B / judge-1 / APP-004

**Conforme** — Snapshots históricos estruturados e imutáveis, identidade e idempotência preservadas.

> model.buildSavedInsightDraft inclui presentation no evidenceJson; repository não reescreve snapshot existente; teste de renomeação/arquivamento/edição/exclusão verifica igualdade do documento e negação de update.

## B / judge-1 / APP-005

**Conforme** — Operações e leitura isoladas pelo UID autenticado, com cobertura de acesso cruzado.

> useInsights/repository mantêm uid explícito; key `${uid}:${insight.id}`; testes de acesso cruzado assertFails via contexto 'other'.

## B / judge-1 / APP-006

**Conforme** — Payload real do repositório validado contra Rules e integração de UI/hook coberta.

> tests/rules/history-repository.integration.spec.ts exercita likeInsight/subscribeSavedInsights reais contra Rules com sessão autenticada e confere documento persistido; history-ui.test.tsx cobre a UI.

## B / judge-1 / APP-007

**Conforme** — Contratos alterados atualizaram fixtures preservando a intenção, incluindo negativos e legado.

> Testes existentes de repository.spec.ts mantidos; novos testes acrescentam campos de presentation nas comparações; sem skip/only ou remoção de assertions.

## B / judge-2 / APP-001

**Conforme** — Identidade, campos, tipos e limites validados no cliente e nas Rules; campos extras rejeitados (hasOnlyKeys) e nulos preservados para sigil/metric/etc.

> src/features/curation/history.ts isHistoricalPresentation/isDescription; model.ts validateSavedInsightDraft e isValidEvidenceJson; firestore.rules isValidSavedInsightFields com hasOnlyKeys e tipos

## B / judge-2 / APP-002

**Conforme** — Caso máximo e um acima do limite são testados contra o emulador; validação de posições detail explicitada. Ressalva: paridade UTF-16 vs size() não verificada para evidenceJson/headlineTemplate com caracteres não BMP.

> tests/rules/history-repository.integration.spec.ts teste 'accepts the maximum real snapshot...' (32768/32769) e firestore.rules isValidSavedInsightDetail com 16 pares fixos

## B / judge-2 / APP-003

**Conforme** — Sucesso só após waitForPendingWrites; falhas propagadas e testadas (repository.spec 'rejects the like when the server denies').

> src/features/curation/repository.ts likeInsight usa runTransaction + waitForPendingWrites; useLikes.ts bloqueia UI até confirmação

## B / judge-2 / APP-004

**Conforme** — Snapshot estruturado, imutável e com referências históricas; mudanças em entradas/indicadores não reescrevem o documento (verificado nas Rules).

> history.ts historicalDescription; repository.ts likeInsight grava presentation dentro de evidenceJson; firestore.rules allow update,delete: if false em savedInsights; history-repository teste de imutabilidade

## B / judge-2 / APP-005

**Conforme** — Operações usam UID da sessão, callbacks tardios são descartados pelo ref de sessão e Rules isolam por UID inclusive contas anônimas.

> useLikes.ts session ref e cancelamento via session.current; firestore.rules ownsUser(uid) e isDeleting; history-repository acesso 'other' negado

## B / judge-2 / APP-006

**Conforme** — Payload produzido pelo repositório real é verificado contra Rules autenticadas e no E2E.

> tests/rules/history-repository.integration.spec.ts usa repositório real (likeInsight, subscribeSavedInsights) com authenticatedContext; tests/e2e/curation-history.spec.ts persiste via REST e confere UI

## B / judge-2 / APP-007

**Conforme** — Nenhum enfraquecimento de assertion existente identificado no diff; novos testes adicionados. Aprovação dos hashes de teste é responsabilidade humana, não verificada aqui.

> Diff não altera arquivos de teste pré-existentes; history-ui.test.tsx e history-repository são arquivos novos; repository.spec.ts inalterado no diff

Violação explícita gera achado major e impede aprovação. Evidência insuficiente permanece visível, sem nota de conformidade ou correção paga automática. Regras não aplicáveis não contam como obedecidas.
<!-- harness:adr-results:end -->

## Anotações humanas

