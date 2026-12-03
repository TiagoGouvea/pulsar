<!-- harness:adr-results:start -->
# Aderência aos ADRs — curation-dedup

Régua: 0ed7cabab37dc6de74fb96d9ccbf6c13e1a052626f9986b7e6304cf4a4c8159f. Resultados por julgador e candidato; não são uma taxa de qualidade geral.

A · z-ai/glm-5.3 · revisão aaa41fcc3dc19784f32a81dc510c377adf55be5b
B · gpt-6.1-terra · revisão 92be2253bfcbefdfcc695d7b7ac5c4273567a588

| ADR | A / deepseek/deepseek-v4.1-flash-1017 | B / deepseek/deepseek-v4.1-flash-1017 | A / anthropic/claude-haiku-5.5 | B / anthropic/claude-haiku-5.5 |
| --- | --- | --- | --- | --- |
| APP-001 | Conforme | Conforme | Evidência insuficiente | Conforme |
| APP-002 | Conforme | Conforme | Conforme | Conforme |
| APP-003 | Conforme | Conforme | Conforme | Conforme |
| APP-004 | Conforme | Conforme | Evidência insuficiente | Conforme |
| APP-005 | Conforme | Conforme | Conforme | Conforme |
| APP-006 | Conforme | Conforme | Conforme | Conforme |
| APP-007 | Conforme | Conforme | Conforme | Evidência insuficiente |

## A / judge-1 / APP-001

**Conforme** — Contratos explícitos e compatibilidade legada preservados; validação no cliente e Rules para o mesmo payload.

> model.ts: isValidEvidenceSignature, isInsightFeedbackDocument aceita legado; firestore.rules: isValidFeedbackSignature + create exige assinatura; repository.ts envia assinatura.

## A / judge-1 / APP-002

**Conforme** — Maior payload continua aceito; nova validação é pequena e não remove verificações das posições.

> tests/rules/firestore.rules.spec.ts mantém 'largest valid snapshot' e boundaries; firestore.rules adiciona apenas isValidFeedbackSignature com size <= 64.

## A / judge-1 / APP-003

**Conforme** — Sucesso só após confirmação do servidor; semântica de pendência preservada.

> repository.ts mantém waitForPendingWrites; subscribeInsightFeedback ignora hasPendingWrites; useLikes aplica pending antes do sucesso.

## A / judge-1 / APP-004

**Conforme** — Snapshots continuam imutáveis e criados na curtida; dislike não apaga snapshots.

> repository.ts likeInsight continua transação snapshot+feedback; isSavedInsightDocument inalterado; firestore.rules mantém snapshots imutáveis.

## A / judge-1 / APP-005

**Conforme** — Isolamento por UID e descarte de callbacks da sessão anterior preservados.

> useLikes.ts mantém session ref e cancelamento; repository.ts mantém uid explícito e 'curation/no-session'; tests/rules/dedup-ui.integration.spec.ts cobre outra conta.

## A / judge-1 / APP-006

**Conforme** — Mudança de persistência coberta por integração real; mocks apenas unitários.

> tests/rules/dedup-ui.integration.spec.ts e curation-repository.integration.spec.ts exercitam repositório real + Rules autenticados.

## A / judge-1 / APP-007

**Conforme** — Contrato evoluído com consumidores e fixtures atualizados; intenção dos testes preservada.

> repository.spec.ts e model.spec.ts atualizam fixture com evidenceSignature; nenhuma assertion removida; negativos de assinatura adicionados.

## B / judge-1 / APP-001

**Conforme** — Contratos explícitos validados no cliente e nas Rules; zero/false/null/ausência distinguidos.

> model.ts mantém `validateInsightFeedbackInput`, `validateSavedInsightDraft`, `isInsightFeedbackDocument`, `isSavedInsightDocument` com limites espelhados por campo; firestore.rules tem feedbackKeys/savedInsightKeys e limites explícitos; curation-repository.integration.spec.ts exercita válidos, inválidos e fronteiras Unicode no emulador.

## B / judge-1 / APP-002

**Conforme** — Maior payload aceito permanece aceito; Unicode e concorrência cobertos.

> firestore.rules mantém `hasValidSavedInsightDetail` validando 16 posições, `hasValidSavedInsightIndicatorIds` até 32 refs; curation-repository.integration.spec.ts testes 'accepts all detail positions at the supplementary Unicode limit' e 'persists maximum snapshot ... under concurrent likes' passam.

## B / judge-1 / APP-003

**Conforme** — Sucesso apenas após confirmação; pendência bloqueia repetição; falha não cria estado órfão.

> repository.ts `likeInsight`/`saveInsightFeedback`/`dislikeInsight` aguardam `waitForPendingWrites`; `subscribeInsightFeedback` ignora snapshots com `hasPendingWrites`; useLikes mantém pending/failed; DashboardPage.test.tsx cobre pendência, falha e confirmação.

## B / judge-1 / APP-004

**Conforme** — Snapshot imutável e estruturado; dislike não cria/apaga snapshot. Ressalva do achado trata frágilidade da identidade, não violação direta.

> repository.ts likeInsight transaciona snapshot+feedback, preserva snapshot existente (mesmo legacy) e não reescreve; firestore.rules `allow update, delete: if false` em savedInsights; material-evidence.integration.spec.ts cobre idempotência, renomeio e alteração de registros.

## B / judge-1 / APP-005

**Conforme** — UID explícito no fluxo, cancelamento/descarte de callbacks tardios e isolamento verificados.

> repository.ts exige `uid`, `throw curation/no-session`; useLikes descarta estado de sessão anterior via `session.current`; DashboardPage propaga `user?.uid`; firestore.rules `ownsUser(uid)`; curation-repository.integration.spec.ts 'rejects access by another session...' cobre isolamento.

## B / judge-1 / APP-006

**Conforme** — Integração real com sucesso, negação, repetição, concorrência e recarga.

> tests/rules/curation-repository.integration.spec.ts e tests/rules/material-evidence.integration.spec.ts usam repositório real contra Rules com contexto autenticado; tests/e2e/insights.spec.ts cobre recarga e feedback legado; logs PERMISSION_DENIED pertencem a negações esperadas com processo aprovado.

## B / judge-1 / APP-007

**Conforme** — Alteração protegida seguiu aprovação humana dos bytes exatos; nenhum teste correto foi removido/relaxado sem justificativa.

> legacyFeedback.spec.ts teve uma assertion alterada de `.toBe(true)` para `.toBe(false)` na linha ~79 com título ajustado, autorizada explicitamente por `approve-tests` sobre 92be2…; demais testes preservam negativos e leituras legadas.

## A / judge-2 / APP-001

**Evidência insuficiente** — Validação cliente e Rules existem, porém o pacote não demonstra equivalência completa dos payloads de borda entre validador e emulador.

> model.ts e repository.ts validam identidade, tamanhos e tipos; firestore.rules espelha os campos de feedback e snapshot.

## A / judge-2 / APP-002

**Conforme** — Testes de limites no emulador e no repositório real cobrindo máximos e Unicode.

> tests/rules/curation-repository.integration.spec.ts testa snapshot no limite de 32768 e template de 800 caracteres; testes de posição de detail com UTF-16; Rules com limites de 8 opções ordinais.

## A / judge-2 / APP-003

**Conforme** — Sucesso só após confirmação do servidor; falha expõe failed sem marcar liked.

> repository.ts likeInsight/dislikeInsight aguardam waitForPendingWrites antes do sucesso; useLikes.ts mantém locks e só atualiza estado após await.

## A / judge-2 / APP-004

**Evidência insuficiente** — Imutabilidade e idempotência cobertas, mas identificação de snapshot legado após mudança superficial não é demonstrada.

> repository.ts likeInsight grava snapshot com evidenceJson/headlineTemplate; firestore.rules bloqueia update/delete de savedInsights.

## A / judge-2 / APP-005

**Conforme** — Isolamento por UID e descarte de callbacks tardios estão implementados e cobertos por integração.

> useLikes.ts reinicia session e locks ao trocar uid; repository usa users/{uid}; firestore.rules exige ownsUser e isDeleting.

## A / judge-2 / APP-006

**Conforme** — Integração real com regras e emuladores presente.

> tests/rules/curation-repository.integration.spec.ts exercita repositório real com Security Rules autenticadas; tests/e2e/insights.spec.ts cobre like/dislike com emuladores.

## A / judge-2 / APP-007

**Conforme** — Fixtures acompanham o contrato sem remover assertions negativas.

> repository.spec.ts e model.spec.ts atualizados para evidenceSignature; testes de rules negativos preservados.

## B / judge-2 / APP-001

**Conforme** — Contratos de identidade e campos validados no cliente e nas Rules; zero/false/null preservados.

> curation/model.ts validateInsightFeedbackInput/validateSavedInsightDraft; firestore.rules feedbackKeys/savedInsightKeys com hasOnly

## B / judge-2 / APP-002

**Conforme** — Casos máximos e BMP/supplementary testados contra Rules.

> tests/rules/curation-repository.integration.spec.ts casos de 32 indicadores, 16 detalhes e 32768 bytes; model.ts limites UTF-16/code points documentados

## B / judge-2 / APP-003

**Conforme** — Sucesso só após confirmação; pendentes não alimentam UI.

> repository.ts saveInsightFeedback/likeInsight aguardam waitForPendingWrites; subscribeInsightFeedback ignora hasPendingWrites

## B / judge-2 / APP-004

**Conforme** — Snapshot imutável e estruturado. Ressalva: legado não reconstruível pode reaparecer, registrada em evidencia-material.md.

> repository.ts likeInsight cria snapshot somente se inexistente; savedInsights update/delete false nas Rules; evidenceJson estruturado

## B / judge-2 / APP-005

**Conforme** — Callbacks tardios descartados por session.current; isolamento por UID.

> useLikes.ts session ref e locks; ownsUser(uid) nas Rules

## B / judge-2 / APP-006

**Conforme** — Integração com Rules reais; negativos verificados.

> tests/rules/curation-repository.integration.spec.ts usa environment.authenticatedContext e payload real do repositório

## B / judge-2 / APP-007

**Evidência insuficiente** — Alteração de assertion foi autorizada com hash exato, mas enfraquece a cobertura do comportamento de supressão legada; não há evidência de que a regressão real foi corrigida em vez de acomodada. Não fundamenta obediência plena.

> legacyFeedback.spec.ts linha ~79 alterada por aprovação de hash

Violação explícita gera achado major e impede aprovação. Evidência insuficiente permanece visível, sem nota de conformidade ou correção paga automática. Regras não aplicáveis não contam como obedecidas.
<!-- harness:adr-results:end -->

## Anotações humanas

