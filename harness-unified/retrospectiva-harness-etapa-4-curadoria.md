# Retrospectiva do harness — Etapa 4 (Curadoria)

Um arquivo deste tipo por final de etapa. Escrito em 02/12/2026 pelo agente orquestrador, com base em `evaluations/4-curadoria/problems.json` (34 incidentes), `.harness/runs/4-curadoria/events.jsonl` e `yarn harness costs`. Custos do SDK são estimativas, não fatura.

## Resultado da etapa
- 8 de 8 tarefas aceitas. Teto final US$ 28,512823 (início: US$ 5). Saldo final US$ 2,14.
- Integrações: storage A, like B, dislike B, dedup B (cherry-pick manual), timeline A (override), history A (ajuste manual + override), privacy B (override), integration A (sem override).
- Eventos: 40 bloqueios de execução, 15 chamadas falhas, 21 rodadas de correção, 13 mudanças de teto, 7 respostas aceitas acima do limite, 23 casos de reparo de JSON registrados, 7 revisões humanas.

## Custos
- Teto da etapa: US$ 5 no início e US$ 28,51 no fim (13 mudanças). Orçar pela média observada, não pela reserva.
- Gasto estimado pelo SDK: cerca de US$ 14 a 15 (inclui reflexões). Só US$ 5,94 foram conciliados (OpenRouter).
- OpenAI direta não concilia por chamada: usar chave administrativa para fechar a conta.
- Reserva fixa de US$ 3,90 por tarefa contra US$ 1,2 a 2,0 gastos de fato (até 3x). Reserva baseada na média observada.
- Haiku custa cerca de 6x o DeepSeek (≈US$ 3,4 contra ≈US$ 0,55 nas tarefas medidas) e foi o que mais reprovou, muitas vezes por falta de evidência.
- A bateu no limite individual (US$ 0,70 na implementação, US$ 0,25 na correção) em dedup, history, privacy e integration. Limite por tipo de tarefa.
- 7 respostas completas foram aceitas acima do limite do julgador; o limite de US$ 0,20 do Haiku é irreal. Calibrar.
- 21 rodadas de correção; várias acabaram em limite ou sem progresso, sem melhorar o código.
- Escopo mínimo na tarefa 7 (≈US$ 0,5) e na 8 (≈US$ 0,65) custou bem menos que a média (≈US$ 1,7). Dimensionar assim desde o plano.

## O que interrompeu a execução
- Chave OpenRouter expirada (401), chave OpenAI expirada (401) e crédito OpenRouter esgotado (402). Checar validade e saldo antes de iniciar.
- E2E estourando tempo com a CPU saturada por outro processo (carga 31). Avisar a carga e reexecutar uma vez o E2E que falhar.
- Porta ocupada disparando correção paga (INC-13). Corrigido, mas custou uma rodada.
- Pacote do julgador acima de 400 mil caracteres (INC-26). Limite herdado do pacote antigo.
- JSON do julgador fora do contrato (23 casos, 7 reincidências do mesmo erro). Exigir saída estruturada por schema.
- Status de ADR inventado (`concern`) parou o parecer (INC-33).
- Pareceres contraditórios do Haiku em like, dedup e history (INC-19, 27, 31). Validar coerência entre severidade e descrição.

## Falhas do harness corrigidas durante a etapa
- Julgamento completo descartado pelo limite de custo (INC-1).
- Julgador avaliou candidato já reprovado nos gates (INC-3).
- Chamada paga de julgador sem candidato elegível (INC-5).
- Mensagens erradas: "correções esgotadas" falso e `--gates-only` ignorado (INC-4 e 8).
- Orientação ao humano ausente ou errada (menus, orçamento, avaliação visual: INC-6, 12 e 16).
- Pedido de orçamento só da próxima chamada, não do bloco inteiro (INC-18).
- Oferta de aumentar limite sem haver o que repetir (INC-21).
- Contexto do julgador sem Markdown e com histórico confundido com fatos atuais (INC-9 e 23).
- Ordem dos campos do snapshot de ADR invalidando o cache (INC-24).
- Dependência de reparo de JSON esquecida na migração (INC-17).

## Falha mais grave
- Preview do A ligado ao backend do B contaminou a avaliação humana (INC-22). Manter o guard de isolamento por candidato.

## Falhas encontradas e corrigidas na reta final
- Não havia como integrar candidato que os julgadores reprovaram: criado `accept --override-judges`.
- Duas tarefas sem dependência rodaram em paralelo da mesma base e uma bloqueou a outra. O plano deve impor ordem ou o harness deve rebasear.
- `--gates-only` parava no candidato esgotado e nem chegava ao outro.
- `approve-tests` recusava liberar um teste que o próprio candidato criou e apagou.
- Aceite do dedup registrado por script avulso, sem comando próprio.
- `accept` exige base idêntica; não há rebase automático.

## Contagem dos 34 incidentes
- 19 do harness (17 de harness mais validade do benchmark e contexto do julgador).
- 7 de código gerado e testes.
- 4 de julgamento.
- 3 de provedor e ambiente.
- 1 de verificação.

## Plano de melhorias para a próxima etapa (para discutir, nada implementado)
Prioridade P1 = fazer antes da etapa 5; P2 = fazer cedo; P3 = avaliar.

- P1 Pré-voo de provedores: validar chave e saldo do OpenRouter e da OpenAI antes de qualquer chamada. Evita 401 e 402 no meio da execução.
- P1 Dependências do plano obrigatórias: não iniciar tarefa sem as dependências aceitas e rebasear a base automaticamente. Evita o bloqueio dedup/timeline.
- P1 Comando oficial de aceite manual: `accept` com override, rebase e registro, sem script avulso, com evento próprio.
- P1 Saída estruturada dos julgadores por schema (ou tool call) para acabar com o reparo de JSON; manter a biblioteca como segunda linha.
- P1 Reserva do bloco calculada pelo gasto médio real por papel, mantendo o máximo como teto de segurança.
- P2 Julgador com poder de bloqueio: um achado `major` precisa de evidência (arquivo e trecho) e coerência com a descrição; sem isso vira `insufficient_evidence`.
- P2 Revisar o Haiku: trocar o modelo, reduzir o escopo do que ele avalia ou usar só como segundo voto.
- P2 Limites individuais por tipo de tarefa e por papel, calibrados pelo histórico desta etapa.
- P2 Conciliação OpenAI por chave administrativa.
- P2 Resumo de custo por tarefa e modelo (real e reserva lado a lado) ao final de cada execução.
- P2 E2E com carga alta: avisar a carga no início e reexecutar uma vez o teste que falhar antes de reprovar.
- P3 Dimensionamento de tarefas: 2 a 3 critérios por tarefa como padrão, conforme o escopo mínimo da 7 e da 8.
- P3 Proteção de testes: separar o baseline da base aceita do baseline dos testes criados pelo candidato na própria tarefa.
- P3 Relatório de encerramento da etapa gerado a partir dos eventos, sem montagem manual.

## Gates (acrescentado em 02/12/2026)
- São 5 gates por candidato: `typecheck`, `lint`, `test` (unitários, functions, Rules e exclusão de conta nos emuladores), `build` e `test:e2e:emulators`.
- Os comandos são globais, iguais para todas as tarefas (`harness.config.json`). Só o contrato `curation-repository` é por tarefa (storage e like).
- Existem também a proteção de testes (assertions e arquivos) e a checagem de portas, que rodam antes dos gates.
- Cada gate roda por candidato a cada revisão (inicial, correções e validações manuais).
- Execuções medidas: 235 (typecheck 48, lint 48, test 47, build 38, E2E 38, contrato 16), ≈93 min no total.
- Aprovação: typecheck 100%, build 100%, lint 98%, E2E 84%, test 81%, contrato 75%. O `test` e o E2E consomem ≈87% do tempo e concentram as reprovações.

## Desempenho por modelo (acrescentado em 02/12/2026)
Custos medidos por chamada concluída ou falha com custo registrado; a implementação do A na tarefa 7 não tem medição. Estimativa do SDK, não fatura.
- DeepSeek V4.1 Flash (julgador): ≈US$ 0,55 no total, 0 lacunas de ADR, formato quase sempre válido. Valeu o preço.
- Haiku 5.5 (julgador): ≈US$ 3,43, cerca de 32% do gasto medido. Gerou os majors sem evidência ou contraditórios (like, dedup, history) e a maior parte das correções pagas. Não valeu o preço.
- GLM 5.3 (A, implementador): ≈US$ 2,6 medidos (7 de 8 tarefas). Barato por token, mas bateu nos limites de custo e tempo, usou as 2 correções em 5 de 8 tarefas e quebrou testes (storage, history, privacy). Só 1 aceite autônomo (integration); 3 aceites precisaram de intervenção manual ou override. Melhor percepção de uso em timeline e history, e os testes de integração mais completos.
- GPT-6.1 Terra (B, implementador): ≈US$ 4,2 (inclui US$ 0,34 de revisão humana). Cerca de 25% mais caro por tarefa, porém mais estável: gates verdes de primeira em timeline, history, privacy e integration, com 0 correções na 7 e na 8. Precisou de ajuda manual em like e no rebase do dedup. Interface mais técnica (history).
- Custo-benefício: nenhum implementador venceu de forma clara. O A custa menos tokens e mais supervisão; o B custa mais tokens e menos retrabalho.

## Aderência aos ADRs
- Nenhum julgador registrou `violated` na versão final das 4 tarefas com a régua (dislike, dedup, history, integration). Timeline e privacy não têm matriz porque a comparação não foi publicada.
- Linhas avaliadas: A 21 (DeepSeek) e 21 (Haiku); B 28 e 28.
- Evidência insuficiente, só pelo Haiku: A 4 (APP-002 ×2, APP-001, APP-004); B 2 (APP-007, APP-002). DeepSeek: 0 nos dois.
- Nos achados `major` de rodadas intermediárias, os ADRs mais citados foram APP-002, APP-004 e APP-007. O A teve mais majors ligados a ADR, mas boa parte veio do Haiku, sem evidência.
- Falta de evidência não é violação. Os números não provam que um modelo respeitou melhor os ADRs.

## ADRs novos sugeridos
- 7 propostas pendentes de decisão sua, nenhuma ativada:
- dedup (6): assinatura material por tipo de insight; matchers compartilhados entre UI e Rules; fallback determinístico para dislike legado; reconstrução de feedback legado por assinatura material; política para feedback legado não reconstruível; estabilidade da identidade material.
- history (1): snapshots legados sem apresentação histórica não devem recalcular texto atual.
- dislike, privacy e integration: nenhuma coletada (a reflexão falhou ou não ocorreu).
- Decisão registrada em `.harness/runs/4-curadoria/tasks/<tarefa>/adr-proposals/REVIEW.md`.

## Rebase (explicação)
- Duas tarefas iniciadas da mesma versão do código (base) deixam uma delas "velha" quando a outra é aceita.
- Rebase é refazer as mudanças da tarefa velha em cima do código novo, e rodar os gates de novo. Foi o que fiz à mão com o dedup B.
- Proposta: o harness rebasear sozinho e só parar se houver conflito ou os gates falharem.

## Decisões e ações de 02/12/2026
- Sete ADRs criados em `docs/adr/application/` (APP-008 a APP-014). Seis são regras de domínio da curadoria (identidade material por tipo, estabilidade, legado) e um é de engenharia (matchers compartilhados). O harness já os carrega (14 ADRs no total) e valem para as tarefas novas.
- Ponto a confirmar: APP-012 registra a política que o Tiago aceitou em curation-dedup (dislike legado não reconstruível reaparece). A proposta original do DeepSeek dizia o contrário (ocultar). APP-013 acrescenta a exceção do modo siglas à proposta do Haiku.
- Rebase automático implementado: `yarn harness rebase <tarefa> <A|B>` e `yarn harness accept <tarefa> <A|B> --rebased`. Zero token de modelo; para em conflito; registra `candidate.rebased` e `rebases/*.json`. Teste novo (aceite, conflito, recusa sem rebase); 184 testes do harness, `tsc` e lint aprovados.
- Chave administrativa da OpenAI salva como `OPENAI_ADMIN_KEY`; uso na conciliação ainda não implementado.
- Implementador do Google: via API direta; dois implementadores por tarefa; possível rodízio por tarefa; nível de esforço tratado como variável do experimento. Pendentes: chave do Google, ID do modelo e desenho do rodízio.
- E2E: proposta de rodar só Mobile Chrome nos gates por tarefa e a suíte completa (Chrome e Safari) na última tarefa e no aceite. Pendente de decisão.

## Decisões e ações de 02/12/2026 (parte 2)
- E2E enxuto: 25% dos cenários cortados no app (64 testes viraram 48; commit `638dcc8`). Saíram as variantes de 430 px dos testes de comportamento, o teste do cabeçalho e o reflow de 430 da tela de conta. Os testes de reflow continuam nos dois tamanhos.
- Perfil rápido de E2E no harness: `e2e.quickProjects = ["Mobile Chrome"]` nos gates por tarefa; `e2e.fullOnTasks = ["curation-integration"]` roda Chrome e Safari. O app lê `E2E_PROJECTS`. Teste novo; 185 testes do harness, `tsc` e lint aprovados. Execução real do E2E pendente (portas ocupadas pelo preview do operador).
- Navegador com mais problemas no histórico: nenhum. Nos logs guardados, 5 falhas no Chrome e 4 no Safari, e as repetidas aparecem nos dois (mesmo spec), ou seja, são do teste ou do código, não do navegador. A única só do Chrome foi sob CPU saturada.
- Chave do Google salva como `GEMINI_API_KEY` em `harness-codex/.env`. A API lista 49 modelos, entre eles `gemini-4-neon`, `gemini-4-hydrogen`, `gemini-4-argon`, `gemini-4-carbon`, `gemini-3.8-flash`.
- Preços Standard por 1M tokens (entrada/saída): Carbon e Argon US$ 4/20; Neon US$ 3/15; Hydrogen US$ 1,50/7,50; 3.8 e 3.6 Flash US$ 0,75/3,75 até 31/12/2026 e US$ 1,50/7,50 a partir de 01/01/2027; 3.5 Flash-Lite US$ 0,30/2,50.
- Pi aceita o provedor `google` (`GEMINI_API_KEY`), mas o catálogo é fixo: os modelos Gemini 4 precisam ser registrados em `model-runtime.ts`, como o Terra.

## Decisões e ações de 03/12/2026
- Primeira tarefa da próxima etapa: `gemini-4-neon` (alias `coder-neon`, esforço `medium`) contra Terra (`coder-b`, `medium`). Reflexão do Terra desligada (`reflection: false` na configuração; o worker registra `reflection.unavailable`).
- Teste curto do Neon via API direta: resposta correta, 39 tokens de entrada, 2 de saída e 19 de raciocínio (centavos). Chave, modelo e `thinkingLevel` aceitos. Teste completo com ferramentas pelo Pi ainda pendente.
- Catálogo do Pi: `gemini-4-neon` registrado em `model-runtime.ts` (US$ 3/15, cache 0,15); `gemini-3.8-flash` ajustado ao preço promocional (US$ 0,75/3,75 até 31/12/2026).
- Trava de coerência dos julgadores implementada (`finding-coherence.ts`): major ou blocker sem arquivo citado, ou cuja descrição diz que não é violação ou que é aceitável, é rebaixado a minor, com o motivo no texto e o evento `judge.findings_downgraded`. Não atinge ADR violado nem os gates. Teste novo; 186 testes, `tsc` e lint aprovados.
- Conflito: a regra do harness exige julgadores de família diferente da dos implementadores. Gemini 3.8 Flash (Google) não pode julgar com Neon como implementador. Julgadores provisórios: DeepSeek e Haiku, até decisão. `judge-gemini` fica configurado, sem uso.

## Decisões e ações de 03/12/2026 (parte 2)
- Exceção registrada pelo Tiago: o Gemini 3.8 Flash julga mesmo com o Neon (mesma família) como implementador. Implementada como `sameFamilyJudges` na política do papel; a regra de famílias continua valendo para todo o resto. Julgadores da primeira tarefa: DeepSeek e Gemini 3.8 Flash (`judge-gemini`, esforço `low`).
- Pré-voo ao vivo (`preflight-live.ts`): consulta gratuita a OpenRouter (saldo da chave), OpenAI e Google (validade), portas dos emuladores e carga da máquina. Reprova antes de qualquer reserva. Roda no `preflight` e automaticamente em `run`, `resume` e `revise` (não em `--check`, `--gates-only` e `--recover-only`). 2 testes novos; 188 testes, `tsc` e lint aprovados.
- Resultado real em 03/12: Google, OpenAI e OpenRouter válidos (saldo da chave OpenRouter US$ 38,98); portas ocupadas pelo preview do operador; carga 5,1 em 10 núcleos.
