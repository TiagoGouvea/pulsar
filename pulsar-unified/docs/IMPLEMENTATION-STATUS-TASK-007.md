# Relato de implementação — task-007

**Requisito:** REQ-3-001 — Motor estatístico determinístico
**Encaminhamento:** verificação independente; sem aprovação pelo implementador.

## Alterações

- Novo módulo `src/features/insights` com o motor estatístico puro da V1: janela móvel de 30 dias corridos, séries diárias agregadas (Soma, Média, Último com desempate por timestamp + ID, Presença), retratos, comparações entre dias, presença explícita, distribuições ordinais, tendências e as quatro associações Fator × Resultado aprovadas.
- Limiares fixos da especificação 6.5.1 em predicados puros exportados (`statistics.ts`), cada um com teste abaixo, igual e acima do limite: cobertura de tendência (4 dias por janela de 7), 1 ponto (escala 0–10), 0,8 desvio-padrão amostral (numérico livre), 14 dias pareados com 5 `Sim` e 5 `Não`, 1,5 ponto, 16 dias pareados com 4 valores distintos, |ρ| ≥ 0,55 e 25 pontos percentuais.
- Spearman com postos médios nos empates e rejeição de séries constantes; desvio-padrão amostral (n-1) sobre dias válidos, sem imputar faltas; desvio zero nunca exibe tendência/associação numérica livre.
- Lacuna, zero e `false` explícito permanecem distintos: dia sem resposta nunca entra em grupo `Não` nem vale zero; pares usam somente dias com Fator e Resultado válidos.
- Seleção de até 5 cartões buscando 2 associações + 2 tendências + 1 resumo factual, com redistribuição de vagas, um cartão por hipótese (`hypothesisKey` + `evidenceVersion` determinísticos) e descarte de comparação quando o mesmo indicador já tem tendência elegível.
- Ordenação por força (efeito ÷ limiar), amostra e novidade (dia mais recente de evidência), sem persistir histórico.
- `desiredDirection` (`neutral`, `higher`, `lower`, `target_range`) só orienta o texto gerado e nunca muda elegibilidade — testado comparando a saída do motor com direções diferentes.
- Frases determinísticas em pt-BR (`describe.ts`): categoria, sigilo dos indicadores (nome ou sigla conforme o olho), números usados, período, dias válidos, tamanhos por grupo, ressalva fixa de não causalidade e faixa ideal explícita quando configurada; sem confiança fictícia nem recomendação de dose.
- Dashboard passa a recomputar os insights após criar/substituir/excluir registros (a assinatura de entradas e indicadores dispara o recálculo) e na abertura de um novo dia (`useTodayLocalDate` move a janela); estado vazio, carregando e erro são explícitos e o teaser metodológico permanece apenas quando não há insights.
- Snapshots de conclusões salvas não são tocados: o motor não escreve no Firestore e as rules de `insights`, `savedInsights` e `insightFeedback` continuam fechadas para a etapa 4.
- `InsightCard` segue o design `dashboard_insights` / `dashboard_dia_14_primeira_correla_o` (categoria, sigilo, frase, métrica compacta, base e ressalva); like/dislike não foi adicionado (escopo da etapa 4).

## Verificações declaradas

```bash
yarn lint
yarn typecheck
yarn test:unit
yarn test:emulators
yarn build
E2E_PORT=3123 yarn test:e2e:emulators
git diff --check -- .
```

Os resultados são declarados pelo implementador, não evidência de aceite nem aprovação independente.

## Decisões e limites

- Variáveis ordinais geram somente retrato e distribuição; nenhuma associação as cruza (sem limiar aprovado na V1). Escalas fora de 0–10 seguem o critério de valor numérico livre.
- “Fator numérico × Resultado numérico” usa Spearman sobre Fator/Resultado de tipo `numeric` **ou** `scale` (escala é variável numérica); o limiar de 1,5 ponto vale apenas para Fator booleano × Resultado em escala 0–10.
- Tendências são geradas apenas para Resultados (Tipo 2 da especificação 6.2); Fatores continuam com retratos, comparações, presença e distribuições. Comparação entre dias aceita qualquer tipo de resposta e usa os dois dias válidos mais recentes.
- Indicadores arquivados continuam contribuindo com histórico para as análises (4.5); apenas o preenchimento cotidiano os ignora.
- O nível de linguagem `sinal consistente` fica reservado: exigiria evidência repetida persistida e pertence às próximas etapas; o motor emite apenas `descritivo` (fatos) e `exploratório` (tendência/associação).
- A comparação simples é descartada quando o mesmo indicador tem tendência elegível (redundância subsumida); retrato e comparação coexistem porque descrevem objetos diferentes.
- O E2E completo apresentou instabilidade pré-existente nos projetos Mobile Chrome/Mobile Safari sob carga paralela dos emuladores (testes passam isolados e falham de forma intermitente também no commit base, verificado com `git stash`); não é regressão desta tarefa.

## Arquivos

- `src/features/insights/types.ts` — tipos e constantes da janela.
- `src/features/insights/dates.ts` — aritmética de dias corridos pura (UTC-safe).
- `src/features/insights/statistics.ts` — estatísticas e predicados de limiar.
- `src/features/insights/engine.ts` — construção e seleção de insights.
- `src/features/insights/describe.ts` — frases determinísticas.
- `src/features/insights/useInsights.ts` — ponte reativa (hook) e cartões descritos.
- `src/features/insights/fixtures.ts` — fixtures compartilhadas dos testes.
- `src/features/insights/engine.spec.ts`, `describe.spec.ts` — 78 testes do motor e do texto.
- `src/components/insights/InsightCard.tsx` (+ teste) — cartão do design.
- `src/pages/dashboard/DashboardPage.tsx` (+ testes) — seção “Descobertas do algoritmo” com recálculo reativo.
- `src/components/ui/MaterialIcon.tsx` — ícones novos (`compare_arrows`, `dataset`, `pie_chart`, `swap_horiz`, `today`).
