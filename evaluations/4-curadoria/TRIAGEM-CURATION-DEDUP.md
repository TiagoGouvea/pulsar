# Triagem dos pareceres — curation-dedup

Revisões finais: A `aaa41fcc3dc19784f32a81dc510c377adf55be5b` (`z-ai/glm-5.3`); B `92be2253bfcbefdfcc695d7b7ac5c4273567a588` (`gpt-6.1-terra` + ajuste manual autorizado de 1 assertion em `legacyFeedback.spec.ts:79` sobre `7bcc21dc017cfffd81593840ff3b7c8b4a140ba4`).

## Resultado mecânico
- **Gates:** A e B passaram integralmente nos 5 gates (`typecheck`, `lint`, `test`, `build`, `test:e2e:emulators`).
- **ADRs (APP-001 a APP-007):** B ficou `Conforme` nos 7 ADRs nos dois julgadores na comparação `66b89234`; A teve 7/7 `Conforme` no DeepSeek e 5/7 `Conforme` + 2 `Evidência insuficiente` no Haiku.
- **Elegibilidade mecânica:** nenhum candidato ficou elegível porque o Haiku reprovou ambos.

## Contradição observada no julgamento de B (catch-22 de legado)
1. Na revisão `66b89234` (DeepSeek **APROVADO**, Haiku **REPROVADO** com 1 major), o Haiku reprovou B porque, quando um feedback legado antigo não podia ser reconstruído, B ocultava a hipótese por precaução ("A regra de legado oculta indefinidamente uma hipótese quando a reconstrução falha, contrariando a exigência de reaparecimento com mudança material real").
2. Na revisão `92be2253`, B corrigiu exatamente esse comportamento (deixou de ocultar quando a reconstrução falha) e atualizou `docs/evidencia-material.md` e `legacyFeedback.spec.ts`. Na reavaliação (`review curation-dedup B`), o Haiku reprovou B pelo motivo inverso ("Para dislikes legados sem reconstrução, a versão rejeitada volta a aparecer sem evidência material nova, contrariando o requisito de supressão").
3. Trata-se de uma limitação inerente a dados legados gravados antes da existência de assinatura material (sem amostra histórica preservada), para a qual qualquer uma das duas escolhas binárias (ocultar ou reexibir quando `!resolved`) é reprovada pelo julgador.

## Ação recomendada
- Não gastar mais verba em novos ciclos de `revise`/`review` para tentar satisfazer requisitos mutuamente exclusivos em `curation-dedup`.
- Preservar os pareceres originais intactos (sem edição).
- Aguardar decisão humana após teste no preview (`yarn harness preview curation-dedup`), decidindo se prefere:
  - o comportamento de `66b89234` (ocultar legado não reconstruível) ou `92be2253` (não ocultar legado não reconstruível) de B, ou o candidato A (`aaa41fcc`).
