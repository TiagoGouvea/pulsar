# Relato de implementação — task-008 (curation-integration)

**Requisito:** REQ-4-001 — Curadoria: like, dislike e timeline de conclusões
**Etapa:** 4 — Curadoria · Tarefa 8 (E2Es integrados, segurança e regressões)
**Encaminhamento:** verificação independente; sem aprovação pelo implementador.

## Escopo

Integração e regressões da curadoria sobre a base aprovada das tarefas 1–7 (`curation-storage`, `curation-like`, `curation-dislike`, `curation-dedup`, `curation-timeline`, `curation-history`, `curation-privacy`). Sem alteração no motor estatístico, na interface aprovada, nas Security Rules ou no harness; sem deploy. PWA, push e IA generativa permanecem fora de escopo (etapas posteriores).

## Alterações

- Novo E2E integrado `tests/e2e/curation.spec.ts`, executado pelos dois projetos do Playwright (`Mobile Chrome` e `Mobile Safari`), com **fixtures determinísticas** (mesma fórmula EXE/ENE de 28 dias já usada pela suíte) semeadas para **dois usuários anônimos autenticados em contextos de navegador separados**.
- Nenhuma alteração em código de produção, regras, funções ou testes existentes (nenhum teste removido, relaxado ou desabilitado).

## Cenário verificado (com valores e IDs)

1. **Duas contas autenticadas**: `session()` cria cada usuário via `accounts:signUp` no emulador de Auth e confirma UIDs distintos; usuário B vive em contexto próprio (`browser.newContext`, sem compartilhar sessão/armazenamento com A).
2. **Curtir e recarregar (A)**: o cartão `Possível associação` (chips `EXE → ENE`, headline “Sua ENE tende a ser maior nos dias com EXE.”) é curtido (`aria-pressed` false → true) e permanece curtido após `page.reload()`.
3. **Mesma conclusão na timeline**: `/saved-insights` lista exatamente 1 item com a **mesma headline capturada do dashboard** (não um recálculo), mais `Possível associação`, `EXE → ENE`, `Janela: …`, `28 dias pareados`; nomes completos (“Exercício”/“Energia”) não vazam no modo siglas.
4. **Detalhes históricos**: o botão `Detalhes:` (alvo ≥ 44px) abre/fecha por clique e exibe os números reais da amostra: `Média com`, `8,571/10 em 14 dias`, `5,429/10 em 14 dias`.
5. **Snapshot persistido (verificação REST contra o emulador Firestore)**: `users/{A}/savedInsights` tem 1 documento cujo `name` fica sob o UID de A (e não de B), com `type=association`, `hypothesisKey=association:exe:ene`, `headline=headline capturada`, `indicatorIds=[exe, ene]`, `sampleSize=28`, `period.to=hoje` e `period.from` dentro da janela de 30 dias, `evidenceVersion` no formato `material1-<sha256>`.
6. **Dislike persistido (A)**: o cartão `Tendência` (ENE) é dispensado por botão ≥ 44px, some do dashboard e **continua oculto após recarga**; o curtimento da associação permanece. `users/{A}/insightFeedback` tem exatamente 2 documentos: `liked/association:exe:ene` e `disliked/trend:ene`; `savedInsights` continua com 1 (dislike não cria snapshot).
7. **Isolamento entre contas**: B inicia com o curtir de associação em `aria-pressed=false`, timeline vazia (“Nenhuma conclusão salva”) e coleções `savedInsights`/`insightFeedback` vazias por REST — nada do que A gravou vaza para B.
8. **B repete o fluxo na própria conta**: dislike de tendência persiste após recarga; curtida da associação grava 1 snapshot sob `users/{B}/savedInsights`, com `name` não contendo o UID de A. Como as fixtures são idênticas e determinísticas, o snapshot de B tem a **mesma headline e o mesmo `evidenceVersion`** de A, provando que os valores vêm da semente e não de escritas de outra conta.
9. **A permanece intacta**: timeline de A ainda tem 1 item com a headline original e as coleções de A mantêm as contagens (1 snapshot, 2 feedbacks) após todas as ações de B; sem overflow horizontal em nenhuma das duas páginas.
10. **Leitura e escrita cruzadas negadas pelas Rules (verificação autenticada)**: com o `idToken` de B capturado do `accounts:signUp` da própria sessão UI, o E2E lê via REST autenticado `users/{A}/savedInsights` (coleção e documento específico) e `users/{A}/insightFeedback` como B: **403 `PERMISSION_DENIED` com negação limpa** (`false for … @ L673/L720`), sem `evaluation error` nem `RESOURCE_EXHAUSTED`. A própria sessão de A lê o mesmo snapshot (200, 1 documento). Uma escrita de B sob a árvore de A também é negada (403) e não deixa estado parcial; as coleções de A seguem com 1 snapshot e 2 feedbacks.

### Correção direcionada (repair 1) — payload máximo e isolamento

11. **Snapshot estrutural máximo do repositório real**: fixture determinística de retrato do dia com **32 indicadores booleanos** registrados hoje; o like pela UI grava via repositório real o snapshot com `indicatorIds` de **32 entradas** (o máximo aceito pelo guard do cliente e pelas Rules), `evidenceJson` com 32 itens ≤ 32.768 caracteres, `headline` e `headlineTemplate` ≤ 800, `detail` com as 3 linhas reais do retrato, e `insightFeedback` com 1 documento `liked`; curtir persiste após recarga e a timeline mostra a mesma conclusão (`(e mais 29 indicadores)`).
12. **Limite de 33 referências**: adicionado o 33º indicador, o like é **rejeitado pelo guard do cliente** (`validateSavedInsightDraft`) sem gravação — `aria-pressed` continua `false`, sem snapshot órfão nem feedback adicional (coleções seguem 1/1), e a timeline preserva a conclusão salva anterior.
13. **Dislike de B sem snapshot**: entre o dislike e o like de B, o E2E afirma `savedInsights` de B vazia e `insightFeedback` com exatamente 1 documento `disliked` — o dislike nunca cria snapshot em nenhuma das contas.
14. **Não reprodução do `evaluation error`**: a revisão do julgador citou `evaluation error at L674/L720` no log de um gate negativo. Na revisão atual, todas as negativas de Rules executadas (suítes de Rules e o REST autenticado do E2E) terminam em **negação limpa** (`false for … @ L673/674/L720`), sem erro de avaliação; o achado não se reproduz nesta base.

## Verificações declaradas

```bash
yarn lint
yarn typecheck
yarn test:unit          # 364 testes — 34 arquivos
yarn test:functions     # 15 testes
yarn test:emulators     # 229 testes de rules + 7 de exclusão de conta nos emuladores
yarn build
yarn test:e2e:emulators # 64 E2E passando nos projetos Mobile Chrome e Mobile Safari
git diff --check -- .
```

Resultados declarados pelo implementador nesta revisão, não evidência de aceite independente. A primeira execução do E2E falhou por um seletor do próprio teste (filtro de categoria com texto exato não casa com o chip que contém a ligadura do ícone Material); corrigido para `hasText`, o padrão já usado pela suíte existente. Sem mudança de contrato, nenhuma assertion existente foi alterada. Na correção direcionada, nenhum gate precisou de ajuste: todas as verificações passaram sem alteração em código de produção, Rules, funções ou testes existentes.

## Decisões e limites

- O E2E não repete o laço de larguras 390/430 das suítes anteriores: a tarefa pede um cenário integrado por navegador (Chrome/Safari), e os widths já são cobertos por `mobile-reflow.spec.ts`, `insights.spec.ts`, `saved-insights.spec.ts` e `dislike.spec.ts`; os descritores de projeto (Pixel 7 / iPhone 15) definem o viewport.
- Verificação REST com `Bearer owner` do emulador apenas lê o que foi gravado; a **negativa de acesso cruzado entre UIDs é exercitada no próprio E2E** com sessões autenticadas (idToken do `accounts:signUp` de cada conta), e permanece coberta também por `tests/rules/*` (APP-006: `PERMISSION_DENIED` esperado não é reprovação). O commit REST autenticado não consegue gravar snapshot válido porque `likedAt == request.time` não é satisfeito sem sentinela do SDK — a escrita negada do E2E usa isso apenas como negativa, e o caminho positivo real continua sendo o repositório via UI (APP-002/APP-006).
- Limite de expressões (APP-002): o payload máximo por campo (headline 800, evidenceJson 32.768, 32 referências, 16 linhas de detalhe, texto Unicode misto) continua verde na suíte de Rules com o repositório real (`tests/rules/curation-repository.integration.spec.ts`); o E2E acrescentou o **máximo estrutural que o app realmente produz** (retrato com 32 referências) e a fronteira de 33 rejeitada pelo guard do cliente.
- Pendências reais: nenhuma identificada nesta tarefa. A instabilidade pré-existente do E2E sob carga paralela dos emuladores, registrada no relato da task-007, não se manifestou nesta execução (64/64 aprovados), e segue como pendência de monitoramento da suíte, não desta entrega.

## Arquivos

- `tests/e2e/curation.spec.ts` — novo E2E integrado da curadoria com dois usuários autenticados.
- `docs/IMPLEMENTATION-STATUS-TASK-008.md` — este relato.