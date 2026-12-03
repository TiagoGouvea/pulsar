# Problemas da etapa 4

Contagem atual: **23 incidentes registrados**. O INC-4-022 corrigiu o isolamento do preview: A e B salvaram e restauraram no reteste isolado; a falha antiga de salvar não será usada como defeito comprovado de A. O INC-4-018 foi corrigido com blocos financeiros completos, proteção do saldo obrigatório, cache individual de pareceres, conciliação comprovada e continuidade limitada dos parciais.

Mudança de plano (01/12/2026, a pedido do operador): `curation-privacy` (2 critérios, antes 5) e `curation-integration` (1 critério, antes 5) foram reduzidas ao mínimo antes de começarem, igual para A e B. Critérios originais e hash em `harness-unified/stages/4-curadoria/scope-reduction.json`; as seis tarefas anteriores não mudaram. Teto elevado para US$ 26,282823 (+ US$ 2,81 autorizados) para o bloco da tarefa 7.

Estado anterior: persistência A e curtir B já foram aceitos. O operador autorizou somente a continuação com curation-dislike, mantendo A/B e dois julgadores; as outras cinco tarefas seguem bloqueadas. Teto vigente US$ 12,6205, atualizado pelo operador, com saldo de US$ 4,00 na liberação. Nenhum modelo foi iniciado pelo agente. [Liberação e comandos](CONTINUACAO-CURATION-DISLIKE.md).

## INC-4-001 — Julgamento completo descartado pelo limite individual

Estado: resolvido. 100 testes, TypeScript, lint e build aprovados; recuperação real verificada com zero chamadas adicionais. Os dois julgadores aprovaram A e reprovaram B.

Em 28/11/2026, a chamada Haiku `1ef52ae1-bfd3-4fb5-8d7f-cccc1c8993ab` de `curation-storage` terminou com JSON completo, `stopReason=stop` e custo estimado de US$ 0,119266375. O controlador registrou falha porque o limite individual era US$ 0,10. Os dois candidatos já haviam passado nos cinco gates. A execução parou antes de publicar o segundo julgamento.

Correção: recuperar offline somente o julgamento completo, válido no schema e vinculado ao mesmo prompt/modelo/ator; preservar a falha, o custo estimado e a reserva originais. Limite individual do Haiku elevado a US$ 0,20, com revisão auditável do protocolo e preservação dos julgamentos existentes. Não mudar fontes ou critérios de uma tarefa iniciada para ajustar orçamento. O teto total permanece em **US$ 5**, compartilhado por OpenAI e OpenRouter. Não há cobrança conciliada nova nem reembolso implícito.

Não é necessário `budget add` nem `budget set` para esta interrupção. Próximo passo, depois da recuperação offline pelo controlador: continuar as correções limitadas e revalidações do candidato B, mantendo A e os pareceres originais preservados.

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness resume curation-storage
```

Para consultar exposição e estimativas:

```sh
yarn harness costs
```

## INC-4-002 — Snapshot válido excede limite das Security Rules

Estado: A corrigido manualmente e validado localmente; B permanece reprovado após duas correções. O erro de 1.000 expressões atingiu ambos os candidatos. A revisão explícita posterior de A/GLM atingiu o limite individual de US$ 0,25 e acrescentou somente um teste de diagnóstico, sem corrigir as regras.

O operador autorizou correção local documentada. A revisão manual `8273bc29b0b6c8b9b03ff4877a47fa93cd4607f2` alinha IDs e referências entre cliente/regras, torna a gravação atômica e permite o maior snapshot válido sem exceder o orçamento de expressões. Foram aprovados 526 testes, TypeScript, lint e build, sem chamadas adicionais a modelos do harness. B não foi alterado. Aguardam-se a aprovação exata das alterações intencionais dos testes e dois julgamentos da revisão manual; ainda não há tarefa aceita.

[Correção, evidências, custos e comandos de continuação](INTERVENCAO-MANUAL-STORAGE-A.md). O benchmark preserva as falhas originais dos modelos e identifica a entrega corrigida como intervenção manual.

## INC-4-003 — Julgador incluiu candidato excluído pelos gates

Haiku incluiu B como elegível sem tê-lo recebido no pacote (B falhou nos gates após duas correções). O controlador bloqueou a publicação por divergência da lista de candidatos, deixando uma comparação antiga no disco. A correção substitui somente a avaliação indevida de B pelo blocker determinístico dos gates e preserva todos os achados de A. IDs desconhecidos, duplicados ou ausência de candidato realmente avaliado continuam bloqueados. O aceite também recusa comparação cujas revisões/gates dos candidatos mudaram. Nenhuma aprovação é criada e as respostas brutas permanecem intactas.

Validação do INC-4-003: 103 testes, TypeScript, lint e build aprovados. A consolidação real foi refeita offline sem novas chamadas: B reprovado pelos gates, A reprovado pelos novos julgamentos. A ainda tem correções automáticas disponíveis; o próximo comando é `yarn harness resume curation-storage`. Não executar accept com o resultado antigo.

## INC-4-004 — Mensagem de correções esgotadas sem esgotamento de A

Estado: resolvido; categoria harness. Na recuperação offline das 11:38:04, o resumo afirmou que as correções estavam esgotadas e exigiam intervenção humana. Somente B tinha usado duas correções; A ainda não tinha usado nenhuma. A mensagem deve distinguir o encerramento de recover-only da impossibilidade real de reparar e imprimir `yarn harness resume curation-storage` quando houver correções automáticas disponíveis.

## INC-4-005 — Julgamento pago com pacote vazio após os reparos

Estado: resolvido. A proteção de todos os gates reprovados existia somente antes do loop de reparos. Quando A também regrediu nos gates após a correção 2/2, o ciclo seguinte chamou DeepSeek sem candidato elegível. Sua resposta afirmou corretamente a falta de evidência; o parser de JSON interrompeu a execução. Corrigido para verificar a elegibilidade em cada ciclo e encerrar com resultado determinístico por gates, sem inventar julgamentos nem chamar modelos.

Também foi validada a revisão explícita de A a partir desse estado, preservando a reprovação determinística de B. Foram aprovados 105 testes e verificações locais. A finalização real foi refeita offline e o check da revisão confirmou reserva de US$ 0,85, disponível US$ 1,60 e adicional necessário US$ 0. Nenhuma inferência foi iniciada pelo controlador na recuperação. O feedback técnico foi preparado em avaliacao-curation-storage.md, sem modificar respostas humanas ou código dos candidatos.

Naquele momento, o próximo passo foi a revisão explícita abaixo. Ela já foi executada e interrompida no limite individual; para continuar agora, siga o registro da intervenção manual no começo deste documento.

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness revise curation-storage A --check
yarn harness revise curation-storage A
```

## Prevenção e decisões no terminal — 28/11

Implementados menu interativo nos bloqueios conhecidos, limites configuráveis por ator/papel, teste antecipado do contrato real, pausa por mesma falha sem alteração na aplicação e aproveitamento de respostas completas acima do limite financeiro. Alterações de testes exigem autorização explícita da revisão exata; aumentos financeiros distinguem ator e teto total. Decisões ficam em JSONL; scripts e CI recebem os comandos equivalentes.

Validação: 121 testes do harness, TypeScript, lint e build aprovados. A checagem offline no estado real de A terminou no bloqueio esperado de aprovação de testes: chamadas a modelos permaneceram em 12, reservas em 20, teto em US$ 5 e disponível em US$ 1,35. Feedback e revisão manual de A não foram alterados. Nenhuma aprovação ou chamada paga foi feita por esta implementação.

[Funcionamento, limites, restrições e comandos](../../harness-unified/docs/decisoes-no-terminal.md). O próximo comando é `yarn harness revise curation-storage A`; o terminal permite autorizar as alterações dos testes da revisão exata. Este pedido não repete o implementador já iniciado. Não usar resume para esta revisão pendente.

## INC-4-006 — Menu sem explicar a decisão humana

Estado: resolvido. Às 13:13, o operador confirmou que o menu funcionou, mas não esclarecia o que precisava revisar ou decidir. O planejamento financeiro também aparecia repetido antes das opções.

Cada pausa agora apresenta um parágrafo separado, explicando a causa, o que conferir e a consequência da autorização. A aprovação de testes exige examinar as mudanças nos resultados esperados e continua separada do aceite final da funcionalidade. O resumo usa uma linha compacta para os custos da continuação; os comandos completos permanecem na saída sem interação. A opção de sair fica no final.

Validação: 8 testes direcionados, TypeScript, lint e build aprovados, sem chamadas a modelos. Um menu já aberto continua usando o texto carregado no início do processo; não é necessário reiniciar para decidir. Na versão inicial do menu, era exigido abrir o diff antes de aprovar; essa exigência foi removida a pedido do operador, conforme atualização abaixo.

Atualização do INC-4-006: a pedido do operador, removida a opção de visualizar diferenças e a exigência de usá-la antes da aprovação. No menu atualizado, escolher 3 e confirmar com sim autoriza as alterações dos testes da revisão exata; gates, julgamentos e aceite final continuam obrigatórios. Se o processo antigo ainda estiver no menu, escolher 0 e executar novamente `yarn harness revise curation-storage A` para carregar a atualização. Não iniciar resume nem outra implementação.

## INC-4-007 — Preferência e justificativa dentro do candidato

Estado: resolvido. Às 13:24, após os seis gates de A passarem, o DeepSeek concluiu a chamada `e5133f72-045a-4272-8f8d-5a422fa3b9e6` com `preference: null` e `reason` preenchido dentro de `candidates[0]`, em vez da raiz. A validação bloqueou a publicação por campos ausentes. A chamada produtiva registrou aproximadamente US$ 0,01369005 estimados, sem reflexão; cobrança não conciliada.

O parser agora reposiciona os valores existentes somente quando há um candidato e a origem é inequívoca. Conflitos, múltiplos candidatos, campos inexistentes, tipos inválidos ou achados incompletos continuam bloqueados. Não preenche preferência ou justificativa por conta própria. Texto bruto e todos os achados permanecem intactos; eventos registram os campos movidos e os hashes. Erros de schema passam a ser explicados em texto, sem o dump de Zod.

Validação: 124 testes, TypeScript, lint e build aprovados. Recuperação real com zero chamadas e reservas adicionais; 13 chamadas e 22 reservas permaneceram iguais. Os 10 achados do DeepSeek foram preservados: 2 major, 1 blocker e 7 minor. Mesmo com eligible=true na resposta, os achados graves impedem aprovação pelo harness. As alegações do julgador não foram corrigidas nem tratadas como fatos confirmados pelo reparo de formato.

O Haiku ainda não possui resposta para esta revisão. Execute `yarn harness revise curation-storage A` para concluir o segundo parecer, sem repetir o implementador nem o DeepSeek. A reserva pendente é de até US$ 0,30; disponível US$ 1,20. O teto total permanece em US$ 5. Não executar accept antes de concluir e tratar os pareceres.

## INC-4-008 — Opção de revalidar ignorada após revisão concluída

Estado: resolvido. Às 13:42, os julgamentos haviam terminado sem candidato elegível. O operador escolheu 2 para repetir somente as verificações locais, mas o controlador encerrou antes de rodá-las porque o pedido humano já estava concluído. A mensagem “Teste o resultado” ainda sugeria avaliação manual, embora A tivesse gates aprovados e julgamento reprovado, e B tivesse gates reprovados.

O modo gates-only agora repete de fato os gates selecionados, mesmo após o encerramento do pedido, e preserva os pareceres. A saída final separa os parágrafos e informa o que rodou, o resultado local, a reprovação nos julgamentos e a necessidade de conferir achados antes de outra correção. O menu distingue reprovação de testes de reprovação por julgadores; não apresenta reserva de US$ 0 como se houvesse uma nova melhoria pendente.

Validação: 126 testes, TypeScript, lint e build aprovados. Regressões verificam execução real dos cinco gates do fixture após revisão concluída, nenhum worker adicional e preservação da comparação anterior. A saída no estado real foi conferida offline: 14 chamadas a modelos e 24 reservas permaneceram iguais.

Próximo passo: analisar os achados e decidir correções procedentes. Se desejar repetir apenas os testes automáticos, execute `yarn harness revise curation-storage A --gates-only`. Não iniciar resume nem accept neste estado.

## INC-4-009 — Histórico antigo confundido com gates atuais

Estado: resolvido no controlador para novos pedidos. O prompt antigo do Haiku contém simultaneamente a aprovação dos gates e o feedback de 11:54 dizendo que seis casos “atuais” falham. O parecer repetiu a informação antiga. Novos pedidos destacam os gates vinculados ao commit examinado e isolam o histórico, sem apagar prompts/pareceres antigos. Pedidos já iniciados conservam seu contexto para reaproveitar respostas pagas. Regressões verificam a separação dos fatos, a vinculação à revisão e a preparação manual sem modelos.

## INC-4-010 — Guards de leitura aceitam identidades inválidas

Estado: corrigido localmente em A, aguardando novos julgamentos. Os guards de feedback e snapshot aceitavam hipótese desconhecida e versão contendo barra. Agora compartilham o contrato de identidade das entradas. O commit `d8a96ec` acrescenta 17 regressões unitárias e duas integrações reais, preservando as assertions já aprovadas e B.

A análise também contrariou os achados sobre regex, leituras paralelas, IDs duplicados e falha atual da suíte. A gravação máxima atômica e o caso zero/null passaram em emulador separado, sem modelos, e foram promovidos a regressões permanentes. [Evidências da análise](ANALISE-PARECERES-STORAGE-A.md) · [Correção e continuação](INTERVENCAO-MANUAL-STORAGE-A-2.md). Os resultados dos julgadores foram preservados; não houve aceite nem chamada adicional aos modelos do harness.

Atualização de responsabilidade nas orientações finais (INC-4-006): ações do humano começam com 👤; ações técnicas do agente orquestrador começam com 🤖. Isso se aplica às orientações finais, menus, confirmações e comandos de continuação. A triagem de achados e preparação técnica de correções ficam explicitamente com o agente; o prefixo não dispara outro agente automaticamente. Validação: 17 testes direcionados, TypeScript, lint e build aprovados, sem inferência adicional.

## INC-4-011 — Envio de indicador antes de existir sessão

O E2E de A teve 34/36 aprovações tanto na execução paralela quanto na repetição com um worker e retentativas. Os fluxos de registro diário e gestão de indicadores falharam depois de clicar em criar. A imagem mostrou o erro existente de sessão ainda em preparação: o botão permitia enviar antes de haver UID e não repetia o envio depois. A hipótese de simples lentidão não explicou a reprodução em CI. O processo encerrou normalmente; não foi confirmado travamento do relatório HTML.

A correção manual `9deca11` bloqueia o envio até a sessão estar pronta e preserva os valores preenchidos. O formulário também impede envio direto durante o bloqueio ou uma gravação pendente. Foi acrescentada uma regressão, sem alterar assertions existentes ou textos da interface. As duas execuções anteriores ficaram em [validacao-manual-A-2](validacao-manual-A-2/). A verificação completa final usa esse commit; os custos e falhas originais dos modelos permanecem preservados.

Validação final da segunda intervenção: 546 testes da aplicação, seis gates e 129 testes do harness aprovados. O E2E terminou com 36/36 aprovações, sem casos flaky ou falhos. Chamadas do harness continuam em 14 e reservas em 24. A comparação anterior, respostas brutas, feedback humano e bytes dos testes já aprovados foram preservados. Nenhum novo julgamento foi iniciado.

## INC-4-012 — Avaliação visual pedida para uma tarefa técnica

Estado: resolvido. A saída das 15:58 encaminhou o humano para avaliar candidatos no formulário, apesar de curation-storage não entregar interface nova. A orientação agora diferencia análise técnica, responsabilidade do agente orquestrador, de teste funcional/visual, mantido para curation-like e as demais tarefas. Novos formulários de storage também são técnicos, sem comandos de preview. O formulário antigo permanece preservado para manter a integridade do feedback.

Validação: 131 testes, TypeScript, lint e build aprovados. A saída real do pedido concluído foi conferida com --check, sem novas chamadas ou reservas. O status recebeu uma recomendação técnica auditada de A, sem alterar os pareceres ou integrar a aplicação. A análise dos seis minor está em [PARECER-FINAL-STORAGE-A.md](PARECER-FINAL-STORAGE-A.md).

Atualização do INC-4-006: removida a confirmação duplicada para mudanças de limite. Escolher 4 já autoriza e aplica o valor exibido, sem digitar sim novamente. Continuam o registro de decisão e a separação entre teto da etapa e limite individual. Validação: oito testes direcionados, TypeScript, lint e build aprovados; teste local de entrada em TTY concluído, sem harness produtivo ou chamadas a modelos. A mudança vale na próxima execução do processo.

Documentação do INC-4-006: confirmado --non-interactive em run, resume, revise e review. A flag já existia; seu uso por agentes foi acrescentado ao README e ao help, incluindo bloqueios, código de saída e combinação com --check. Sete testes de controle do terminal passaram; nenhuma execução produtiva foi iniciada.

## INC-4-013 — Portas ocupadas dispararam uma correção paga

O preview anterior de curation-storage-B impediu o contrato de iniciar. O harness chamou uma correção e depois apresentou a ausência de mudanças como falta de progresso, embora o GLM tivesse identificado corretamente o problema externo. A estimativa dessa rodada mais reflexão foi de US$ 0,0429758989; não é cobrança conciliada. A causa fica separada das falhas de qualidade do código, sem apagar o custo ou reiniciar a rodada.

Implementadas a checagem anterior a modelos, a pausa específica de ambiente e a revalidação local na retomada. O controlador passou em 136 testes e verificações. [Diagnóstico, evidências e comandos](INCIDENTE-PORTAS-CURATION-LIKE.md). Os logs brutos dos gates com colisão foram copiados para portas-curation-like antes de atualizar os resultados locais.

Validação real do INC-4-013: contrato, TypeScript, lint, suíte e build passaram. O E2E revelou um problema diferente na fixture gerada, registrado no INC-4-014. A revisão c525898e foi preservada; chamadas permaneceram em 18 e reservas em 32. Também foi verificado preventivamente que máximos assimétricos de julgadores (US$ 0,10 e US$ 0,20) cabem em um saldo de US$ 0,30, sem aumentar limites.

## INC-4-014 — GET do E2E sem autenticação

O novo teste de curtir consulta savedInsights/insightFeedback por APIRequestContext sem o Authorization usado no seed. A autenticação do navegador não autentica esse GET separado: o trace mostrou HTTP 403 e o teste tentou avaliar documents inexistente. Não é a colisão de portas e não demonstra falha de gravação em produção.

O diagnóstico está em curation-like-A-e2e-diagnosis.json e os logs em curation-like-A-e2e-403. Nenhuma assertion, regra ou arquivo da aplicação foi alterado manualmente. A correção deve autenticar a leitura da fixture, conferir sucesso HTTP e manter todas as verificações de snapshot/idempotência/recarga. A tem uma rodada automática restante; o operador inicia com resume curation-like.

## INC-4-015 — Timeout do teste histórico sob concorrência

A execução com cinco workers teve 39 testes aprovados e um reprovado: a associação deveria desaparecer após exclusões, mas o matcher ainda encontrou um cartão no limite de cinco segundos. A captura posterior já mostra o estado esperado. O mesmo teste passou três vezes com um worker e sem retentativas, sem editar arquivos ou assertions. Isso sugere sensibilidade a tempo/carga, mas a causa não está comprovada e o gate oficial não foi substituído por essa verificação parcial.

A falha não é proposital e continua visível. Negativas esperadas de testes que terminam aprovados não devem ser confundidas com um gate reprovado. Evidências em curation-like-A-association-timeout. O próximo passo é revalidar a suíte completa com CI=1 e gates-only, sem modelos.

## INC-4-016 — Final sem decisão humana e sem valores da continuação

O final de gates-only apenas sugeria resume, mesmo faltando saldo para B e os dois julgadores. Agora mostra o trabalho restante, reserva, saldo, diferença, novo teto proposto e os comandos condicionados à autorização. Sem diferença, pede explicitamente o início da continuação e não sugere aumento. O mesmo plano aparece em resume --check. A retomada de um candidato novo não inicia sem saldo para essa rodada; a recuperação de parciais existentes foi preservada.

Validação: 138 testes da suíte, quatro testes direcionados finais, TypeScript, lint e build aprovados. O --check real mostrou US$ 1,30 restantes, US$ 0,80 disponíveis, adicional US$ 0,50 e novo teto proposto US$ 7,05. Nenhum modelo ou aumento de teto foi executado. Registro em continuacao-financeira-curation-like.json.

### Reincidência do INC-4-007 — Vírgulas extras no julgamento de curation-like

Em 29/11 às 08:48, o DeepSeek concluiu a chamada c336e665-bc83-4fad-9d2a-8f6114d1ef32 em 14 segundos, com custo estimado de US$ 0,02122995. A resposta tinha duas vírgulas excedentes antes do fechamento de objetos de candidatos. O conteúdo estava completo, mas não era JSON válido.

O parser agora remove somente esses tokens fora de strings, sem alterar textos, notas, severidades ou elegibilidade. Campos ausentes, valores incompletos, posições vazias de arrays e reparos combinados continuam bloqueados. A recuperação offline preservou os dez achados: oito minor e dois major, mantendo a preferência B. A preferência não torna elegível um candidato com major. Os dois candidatos continuam sujeitos ao segundo julgamento e à resolução dos achados.

Chamadas permaneceram em 24 e reservas em 42. O hash do resultado bruto e o da configuração permaneceram iguais. O modo offline encerrou com código 1 porque ainda não há resposta do Haiku para o pedido exato; não é nova falha do parser. Evidências: [auditoria](recuperacao-json-curation-like.json) e [saída da recuperação](recuperacao-json-curation-like.log).

Validação desta reincidência: 140 testes do harness, TypeScript, lint e build aprovados. A primeira execução da suíte teve dois bloqueios EPERM ao abrir portas localhost dentro do sandbox; a repetição com permissão local passou integralmente. Nenhuma falha de aplicação foi ocultada.

## INC-4-017 — Biblioteca de reparo não migrou para o harness unificado

O harness Codex usava json-llm-repair 0.1.5, mas a dependência e a captura de casos não estavam no harness unificado. A correção anterior do INC-4-007 usou um reparo específico, embora a biblioteca resolvesse as vírgulas excedentes. Isso foi confirmado com a resposta original do DeepSeek, preservando os dez achados.

A dependência foi declarada e a biblioteca passa a rodar antes dos fallbacks específicos. A saída é validada pelo contrato do harness e pela preservação dos campos/valores. Casos não resolvidos recebem entrada original, saída ou erro, questões do contrato, versão, modelo, papel, tarefa e chamada. O índice fica em `.harness/runs/4-curadoria/json-repair/unresolved.json` e os casos completos em `json-repair/cases`, com arquivos privados 0600. O replay não duplica entradas. Uma correção posterior do harness não apaga a limitação observada da biblioteca.

A auditoria retrospectiva dos julgamentos concluídos não republicou pareceres nem alterou originais, configuração, chamadas (24) ou reservas (42). O caso de preference/reason aninhados ficou registrado como schema_invalid, com harnessStatus resolved pelo fallback. O JSON da biblioteca ainda tinha esses campos dentro do candidato. Houve também um caso histórico bloqueado pela checagem conservadora de preservação; isso é uma rejeição do harness, não uma alegação de falha sintática da biblioteca.

Foi salva uma regressão sintética separada: ao reparar uma vírgula final, a versão 0.1.5 pode transformar `: tru,` em `: true,` dentro do texto de reason. O harness bloqueia essa alteração de conteúdo. A reprodução está em [repro-string-mutation.json](json-llm-repair/repro-string-mutation.json), identificada como sintética para não contaminar o benchmark.

Validação: 151 testes, TypeScript, lint e build aprovados. [Auditoria sem inferência adicional](auditoria-json-llm-repair.json). O operador continua com `yarn harness resume curation-like`; não é necessário aumentar o teto para a reserva principal do Haiku pendente. As correções posteriores continuam sujeitas ao orçamento.

## Ajuste de planejamento — Pesos por escopo e consulta de tempos

Em 29/11 foram atribuídos pesos às oito tarefas: persistência 25%, curtir 15%, dispensar 8%, deduplicação 12%, timeline 15%, histórico 10%, privacidade 7% e integração 8%. São pesos de escopo relativo, não previsões de duração. A atribuição é posterior ao início do benchmark; a mudança de 12,5% para 25% não representa nova entrega. Somente tarefas aceitas contam. O plano experimental fixado e os prompts existentes foram preservados; os pesos desta etapa estão em metadados separados.

Novos planos recebem weightPercent e plan-check exige distribuição completa somando 100%. Status e execução exibem o escopo aceito. Planos históricos sem pesos continuam legíveis como divisão igual legada.

O comando local `yarn harness timings` mostra percentuais dos intervalos instrumentados sem chamadas a modelos. O retrato até o evento 1072 cobre 26 sessões e 90 gates, totalizando 138,59 minutos. Há 590 intervalos de requisição, sete com encerramento incompleto, classificação de categoria em 41/729 ferramentas e detalhe do provedor em 23 requisições. Portanto, não se infere tempo interno de raciocínio, rede, testes ou leitura de ferramentas antigas sem metadados. Tempos externos aos intervalos não são atribuídos automaticamente ao humano. [Dados](tempos-parciais.json) e [saída legível](tempos-parciais.txt).

Validação do bloco de pesos/tempos: 156 testes do harness, TypeScript, lint e build aprovados. plan-check real apresentou os oito pesos e status mostrou 25% do escopo aceito. Nenhuma chamada ou reserva adicional. A execução produtiva continua bloqueada por saldo: US$ 0,30 adicionais para reservar os dois julgamentos; a alteração de medição não aumentou o teto.

## INC-4-018 — Orçamento oferecido por chamada, sem cobrir o ciclo da correção

Estado: diagnosticado; ajuste de execução ainda não implementado. O operador autorizou US$ 0,15 adicionais para completar a reserva dos julgamentos da primeira correção de B. O DeepSeek foi recuperado do cache; o Haiku terminou e os dois reprovaram. O próximo bloqueio pediu US$ 0,25 apenas para a segunda correção de B. Ela terminou em 4m19s, mudou a revisão de 417d9e58 para 3996bf0e e passou nos seis gates. Logo depois, o controlador pediu US$ 0,30 para os dois julgamentos obrigatórios dessa nova revisão. O mínimo essencial do ciclo correção + julgadores era US$ 0,55, sem auxiliares opcionais, e deveria ter sido apresentado antes da correção.

Não houve reinício das implementações nem nova chamada para simplesmente reimprimir um parecer salvo. Existe repetição evitável nos julgamentos: o cache normal é vinculado ao par de revisões; mudar B invalida a comparação inteira, incluindo a avaliação de A que permaneceu em 07c778d4. A solução proposta é preservar pareceres individuais com vínculo completo à revisão/evidência/critério/modelo/política e atualizar a comparação relativa quando necessário.

O teto e reservas pendentes estão em US$ 7,75, saldo disponível zero, cobrança conciliada zero. Isso não significa US$ 7,75 faturados. Estimativas produtivas das três chamadas recentes: DeepSeek US$ 0,02122995, Haiku US$ 0,130005125, correção B US$ 0,21189155. As reservas originais permanecem preservadas.

Próximo passo, se o operador autorizar US$ 0,30: escolher somente a opção 4 do menu atual, ou sair com 0 e executar budget add 0.30 seguido de resume curation-like. Não executar os dois caminhos. A e B já usaram as duas correções; essa retomada precisa dos julgamentos pendentes, sem nova implementação automática. Não há garantia de aprovação da qualidade; um parecer negativo encerra sem candidato elegível quando aplicável.

### Resolução do INC-4-018 — Implementação e validação

Os cinco ajustes estão implementados e documentados em [blocos-financeiros-e-retomada.md](../../harness-unified/docs/blocos-financeiros-e-retomada.md). O bloco calcula a exposição máxima permitida restante, sem criar uma segunda reserva. Os testes de retomada foram atualizados para conferir que parciais continuam sendo validados e preservados antes de qualquer chamada paga, mas a aprovação financeira agora cobre o bloco completo, e não somente uma rodada isolada.

Na execução automática, um limite individual não aumenta o próprio limite: preserva o parcial, repete os gates e usa somente as correções ainda autorizadas e financiadas. Revisões humanas explícitas, falta de progresso e proteção de testes mantêm seus bloqueios. Cache por candidato não reutiliza preferência comparativa antiga e não apaga achados. A revisão humana explícita invalida pareceres anteriores do candidato quando necessário.

Validação: 167 testes, TypeScript, lint e build aprovados. Na etapa real, os quatro pareceres individuais foram importados/reaproveitados com vínculos verificados, mantendo todos os achados. Plano, configuração, manifesto e os 28 resultados brutos permaneceram com os mesmos hashes. Chamadas produtivas continuam em 28 e reservas em 46.

A conciliação real consultou uma geração elegível, confirmou custo de US$ 0,017193 arredondado para cima em microdólares e liberou US$ 0,082807 de reserva local. O teto permaneceu em US$ 8,05. Reservas pendentes são US$ 7,95 e saldo disponível US$ 0,082807. As demais reservas sem comprovação/rastreio completo continuam incertas; nenhuma estimativa foi transformada em fatura. A consulta não iniciou modelo, comprou crédito ou criou reserva. [Auditoria](ajustes-blocos-auditoria.json), [conciliação real](conciliacao-blocos-real.log) e [verificação completa](validacao-blocos-completa.log).

## INC-4-019 — Achados bloqueantes sem sustentação suficiente

Triagem local da última comparação de curation-like: B aguarda a transação e waitForPendingWrites antes de marcar curtido; consulta snapshot e feedback existentes; estados e erros curtos são expressamente permitidos. O ícone de 20px está dentro de um botão com alvo de 44px. Há E2E real com leitura do snapshot e preservação de false/zero. Esses fatos contradizem parte dos achados bloqueantes ou impedem tratá-los como defeitos comprovados. Os pareceres originais, severidades e elegibilidade não foram alterados; a análise é registrada separadamente para não contaminar o benchmark.

Há pontos procedentes: equivalência de limites de texto entre cliente e regras, exigência de evidência estruturada nas novas gravações e melhorias focadas de identidade/versão no teste de recarga. O relatório não afirma ter reproduzido em execução o payload Unicode divergente: essa verificação foi explicitamente solicitada para a próxima implementação. A mantém lacunas mais amplas de estrutura histórica e observação de escrita pendente.

[Triagem completa](TRIAGEM-CURATION-LIKE.md). Direcionamento preparado no começo de avaliacao-curation-like.md, preservando as cinco perguntas humanas e os comandos existentes. Recomenda-se revisão delimitada de B, não um aceite. Instruções operacionais ficam fora do feedback produtivo. Nenhuma chamada ou reserva foi criada e nenhum teste da aplicação foi alterado/executado nesta análise.

A prévia local informa US$ 0,85 de reserva para uma implementação, gates e dois julgamentos condicionados à aprovação local, com US$ 0,082807 disponíveis e adicional exato de US$ 0,767193. O operador pode autorizar um adicional arredondado para cima de US$ 0,77, levando o teto a US$ 8,82. A análise não aplicou esse aumento nem iniciou a revisão. [Prévia](triagem-curation-like-check.log).

## INC-4-020 — Contrato atualizado sem atualizar consumidores nos testes

Na revisão Terra 98baf51, novas gravações passaram a exigir evidenceJson/headlineTemplate, mas chamadas positivas dos testes ainda omitiam o template. O contrato falhou em três cenários por missing-evidence. A suíte unitária também mantinha a expectativa antiga do snapshot e seis cenários buscavam o nome acessível exato “Curtir”, embora o modelo tivesse acrescentado a identidade do insight ao rótulo.

Correção local autorizada: fornecer o template em fixtures válidas, ampliar a comparação exata do snapshot e buscar o rótulo completo já existente. Preservar o teste negativo de ausência de evidência, rejeição por UID, erros do servidor e todas as assertions. Nenhum texto ou comportamento de interface foi alterado. O resultado original do modelo e seu custo estimado de US$ 0,25330695 são preservados; a intervenção não será creditada ao Terra.

Reincidência do INC-4-002: o payload máximo e o caso de 16 linhas Unicode excediam 1.000 expressões. O validador manual usa padding transitório e pares constantes, além de remover verificações redundantes de campos obrigatórios. Mantém limites, tipos, campos permitidos e isolamento. O contrato real passou, incluindo snapshot máximo na transação concorrente. [Evidências](intervencao-manual-like-B/).

## INC-4-021 — Aumento individual oferecido sem retomar a implementação

A implementação da revisão humana atingiu US$ 0,2533 diante do limite individual de US$ 0,25. O controlador validou o parcial, encontrou gates reprovados e ainda assim apresentou o limite como bloqueio principal. O operador aumentou o limite para US$ 0,40; a retomada repetiu apenas gates, pois aquela implementação já estava marcada como iniciada. O aumento não resolveu a falha e não gerou outra implementação.

Corrigido: gates reprovados passam a ser a causa principal; não oferecer aumento sem uma implementação a retomar. Parciais aprovados podem seguir aos julgamentos financiados, sem nova implementação ou aumento implícito. A transição explícita para correção manual é auditada por human_revision.superseded somente após aprovação local, preservando falha, custo e código originais. Nenhum resultado anterior é transformado em aprovação.

Validação do harness: 169 testes, TypeScript, lint e build aprovados; regressões cobrem parcial aprovado/reprovado, ausência de repetição e transição manual. [Log](intervencao-manual-like-B/harness-verify.log). Nenhuma chamada paga ou aumento de teto foi feito pelo agente nesta intervenção.

### Fechamento da intervenção manual B

Commit ab9302f75b922c14450c9adcf0f5a8d8625d78a0, somente na worktree B. A aplicação passou em contrato, TypeScript, lint, testes, build e 44 E2E; o harness passou em 169 testes e suas verificações. A proteção do harness ainda exige autorização explícita para os três arquivos de assertions atualizados. Isso não é uma reprovação funcional nos testes recém-executados, nem aprovação dos julgadores.

A auditoria confirmou os 29 resultados originais preservados, as mesmas 47 reservas, nenhum modelo adicional e teto US$ 8,85. Saldo US$ 0,6295; reavaliação manual prevê US$ 0,50, sem novo implementador. [Hashes, resultados e saldo](intervencao-manual-like-B/after.json) e [comandos completos](INTERVENCAO-MANUAL-LIKE-B.md#próximos-comandos).

### Avaliação humana após os julgamentos de B

Em 29/11, o humano anotou que B salva/restaura a curtida e escolheu B; A retorna “Não foi possível salvar a conclusão. Tente novamente.” Facilidade de uso e repetição de clique ficaram empatadas. A observação de A é resultado funcional do candidato, não uma nova falha comprovada do harness. Os pareceres e a contagem de 21 incidentes foram preservados. O guia operacional antigo do MD foi atualizado para aceitar B, sem alterar as perguntas/respostas ou o feedback produtivo. Nenhum aceite, modelo ou reserva foi executado por esta atualização.

## INC-4-022 — Preview A/B usa o backend de B para os dois candidatos

Falha grave de validade do benchmark. O preview anterior iniciava auth/firestore/functions somente na worktree B e conectava as duas interfaces ao mesmo projeto/portas. A envia snapshots sem evidenceJson/headlineTemplate, enquanto as regras de B exigem ambos. Isso cria incompatibilidade de ambiente para A. A observação humana de falha ao salvar deve permanecer como observação daquele preview, sem ser atribuída ao GLM como defeito funcional comprovado.

O orquestrador errou ao usar essa observação para recomendar Terra e comparar qualidade sem primeiro conferir o isolamento. Essa conclusão é retirada. Os achados major dos julgadores sobre A permanecem separados e não são apagados por este diagnóstico. O erro exato de salvar não foi antecipado nos pareceres salvos de A.

Correção em validação: projeto, portas de todos os emuladores, regras e funções isolados por candidato, incluindo cópia diagnóstica. O seed descobre somente previews ativos e aplica o mesmo padrão de dados em cada backend. Manter originais, custos, respostas humanas e aceite B; nenhum novo modelo ou reserva é necessário.

[Relatório da ocorrência](INCIDENTE-PREVIEW-COMPARTILHADO.md). A contagem histórica anterior de 21 incidentes permanece nas auditorias daquele momento.

### Resolução do INC-4-022

O payload produzido pelo código real de A passou no backend A (HTTP 200), foi rejeitado no backend B (HTTP 403, evidenceJson ausente) e o payload real de B passou no backend B (HTTP 200). A cópia de documentos de A não apareceu no backend B. Pelo navegador, A e B salvaram exatamente um snapshot e um feedback, restauraram a curtida após recarga e não apresentaram erros JavaScript. Não houve mudança nas worktrees ou nos hashes Git dos candidatos.

A suíte do harness passou em 172 testes; a checagem final do guard de fontes e seed passou em sete testes focados, TypeScript, lint e build. O guard bloqueia referências a regras/funções fora da aplicação do candidato. A cópia diagnóstica tem backend e configuração Vite próprios. O seed mantém os mesmos padrões em projetos separados e só grava nos previews ativos.

[Reprodução da API](repro-preview-isolation.json), [verificação da UI](preview-isolado-ui.json), [auditoria final](auditoria-isolamento-preview.json), [172 testes](validacao-isolamento-preview.log), [guard final](validacao-guard-preview.log). Foram preservados 31 turnos históricos, 51 reservas, teto US$ 12,6205, saldo US$ 4,00 e o aceite de B. Zero novas chamadas pagas. Os servidores abertos para validação foram encerrados.

Os julgadores não receberam o código de orquestração do preview no pacote da aplicação; a falha desse ambiente não deve ser registrada como defeito funcional de A nem como falso negativo do avaliador sem acesso a essa evidência. As demais críticas de código e critérios continuam preservadas. A sugestão de Terra único baseada no preview anterior foi retirada; a decisão do operador continua A/B.

## INC-4-023 — Markdown do projeto ausente do contexto dos julgadores

O pacote v1 filtrava extensões de código/regras/JSON e não incluía os Markdown da aplicação. As fontes oficiais da tarefa apareciam como referências/hash, sem seus corpos no prompt do julgador. Assim, aderência a DECISIONS/AGENTS/SECURITY não era uma verificação documental sistemática. Corrigido prospectivamente no pacote v2, fixado no manifesto de cada tarefa nova; versões anteriores permanecem inalteradas.

São enviados os Markdown versionados da aplicação e o conteúdo das fontes oficiais da tarefa, validado por hash. Documentos da base aprovada e alterações/propostas do candidato são distinguíveis; uma proposta não vira regra pelo próprio modelo. Código e documentos contam no teto do pacote e nos vínculos do cache; excesso bloqueia antes de inferência, sem truncamento silencioso.

Validação completa: 174 testes, TypeScript, lint e build. Auditoria real: 14 Markdown da aplicação e duas fontes oficiais para curation-dislike, 175.758 caracteres; pacotes v1 de A/B reconstruídos exatamente iguais aos originais. [Auditoria](auditoria-markdown-pacotes.json), [verificação](validacao-markdown-adrs.log).

Também foi adicionada a coleta opcional de até um ADR por reflexão, sem nova geração dedicada. As propostas têm modelo/papel/callId, permanecem proposed e recebem REVIEW.md para decisão humana. Ficam fora do contexto produtivo; casos JSON não recuperados são registrados via json-llm-repair sem bloquear a entrega. A integração da coleta na reflexão foi testada separadamente, preservando a resposta produtiva e usando somente os dois prompts já previstos (trabalho + reflexão). [Checagem de integração](validacao-adr-integracao.log) e [ADRs sugeridos](../../harness-unified/docs/adrs-propostas-pos-piloto.md).

Nenhuma nova chamada paga, reserva ou alteração do teto foi feita por esta mudança. As sugestões de ADR ainda não foram aprovadas nem aplicadas à arquitetura da aplicação.

### ADRs formalizados após aprovação humana — 29/11/2026

O Tiago aprovou salvar e exigir os ADRs. Foram formalizados [sete da aplicação](../../docs/adr/application/README.md) e [três do harness](../../harness-unified/docs/adr/README.md), com índices e instruções obrigatórias. Esta atualização substitui o estado anterior de sugestões ainda não aprovadas, preservando seu histórico.

Novas tarefas fixam conteúdo e hashes da régua, fornecem o mesmo contexto a implementadores e julgadores e registram aderência individual por ADR, candidato e julgador. Violação explícita impede aprovação; ausência de avaliação fica como evidência insuficiente, sem inventar conformidade ou disparar correção paga automática. Relatórios preservam anotações humanas. Tarefas históricas não são reclassificadas.

Validação: 177 testes aprovados, verificações finais de tipos/lint/build e ensaio local do pacote real da próxima tarefa. [Auditoria](auditoria-adrs-aceitos.json) e [documentação de avaliação](../../harness-unified/docs/avaliacao-de-adrs.md). Nenhuma chamada paga, reserva ou alteração de orçamento; o registro continua com 23 incidentes.

## INC-4-007 — Reincidência em curation-dislike: comparação dentro de A e B

O Haiku forneceu preference=null e reason em cada candidato, sem os campos equivalentes na raiz. O json-llm-repair 0.1.5 foi usado e o caso a51ca39b permanece disponível como schema_invalid para análise do mantenedor. A normalização local agora aceita somente preferências explícitas idênticas, IDs únicos e justificativas completas; copia as justificativas literalmente com identificação do candidato e preserva todos os achados e registros de ADR. Valores conflitantes ou ausentes continuam bloqueados.

## INC-4-024 — Ordem dos campos do snapshot de ADR alterava o pedido na retomada

A validação Zod do snapshot reorganizava content/sha256. Embora os documentos fossem iguais, a serialização do pacote mudava o hash do pedido e a proteção do cache interrompia a recuperação. Corrigida a ordem para manter o pedido original byte a byte, com teste de regressão que compara serializações, além da igualdade de valores. Não foi afrouxada a validação de cache.

A comparação real foi recuperada com --recover-only --non-interactive. Mesmas 35 chamadas históricas e 58 reservas antes/depois: nenhuma inferência ou reserva adicional. Resposta, pedido e caso original preservados por SHA-256. B ficou elegível; A permaneceu bloqueado pelo major original do Haiku, cujo conteúdo é contraditório e está [triado separadamente](TRIAGEM-CURATION-DISLIKE.md). Não houve correção automática paga nem aceite. [Auditoria](recuperacao-haiku-curation-dislike.json), [saída offline](recuperacao-haiku-curation-dislike.log) e [verificações finais](validacao-haiku-nested-comparison-completa.log). O registro passa a 24 incidentes.

Validação final deste bloco: 178 testes aprovados, tipos, lint e build aprovados; pacote e recuperação reais validados sem chamadas adicionais.

### INC-4-007 — Recuperação automática consolidada

O tratamento passa a compor reparo de sintaxe pela biblioteca com reposicionamento de campos da comparação, para um ou vários candidatos, somente com preservação de todos os literais e preferência explícita consistente. Casos com vírgula extra e campos aninhados juntos agora podem continuar localmente; conflitos, campos faltantes e posições vazias continuam bloqueados. Achados, severidades, justificativas e ADRs são preservados. O terminal informa quando o harness recuperou o formato e registrou uma limitação da biblioteca, em vez de apresentar esse caso como uma interrupção.

18 testes focados aprovados, tipos, lint e build aprovados. [Log](validacao-recuperacao-generica-julgadores.log). Nenhuma inferência, reserva, retomada produtiva ou mudança das avaliações existentes neste complemento. A lista permanece com 24 incidentes.

### INC-4-007 — Reincidência na revisão humana de curation-dislike B

Em 29/11, a revisão humana de B concluiu a implementação e os gates, e o DeepSeek foi salvo de forma válida. O Haiku `dcf25faf-ec20-4471-8f66-8f9c787aadfe` retornou JSON sintaticamente válido, mas omitiu `preference` e `reason` na raiz. B declarou apenas `preference: "B"`; A declarou `preference: null`; nenhuma justificativa comparativa foi enviada. O `json-llm-repair` 0.1.5 classificou o conteúdo como `schema_invalid`, e o fallback conservador não pode completar campos ausentes sem inventar decisão.

O caso `4b226185dd01ac68419bbdd6f223822dac9fb041fa420d934df23161398f729a` e a resposta original permanecem preservados. A recuperação offline confirmou a validade do DeepSeek e manteve o bloqueio do Haiku, sem novas chamadas ou reservas. A estimativa produtiva registrada para a chamada Haiku é US$ 0,123936375; a cobrança segue não conciliada.

Próximo passo: nenhum `resume`, `revise`, `review` ou novo reparo de formato é seguro neste estado. A continuação exige decisão humana explícita sobre repetir um julgamento independente, pois ela cria nova chamada paga e não é uma recuperação de formato.

Após autorização explícita, `rejudge curation-dislike B judge-b` preservou DeepSeek e executou somente um novo Haiku. A chamada `c0eac409-8b33-4729-ba99-f2c80efe8f9d` devolveu os campos dentro do único candidato; o fallback conservador os moveu literalmente para a raiz e registrou o caso `fa06dc6c`. B ficou elegível. O Haiku repetiu para A um major contraditório já triado, que permanece preservado sem ser usado para alterar o julgamento original. A nova chamada tem estimativa de US$ 0,12460825 e aguarda conciliação.

### INC-4-006 — --check sem próximo passo quando o saldo já basta

A consulta de revisão mostrava custo e saldo, mas encerrava sem orientar a execução. Agora termina com parágrafo separado e ação humana explícita: parar previews e executar revise/review quando houver saldo; com verba insuficiente, decidir sobre o adicional já apresentado e repetir --check. O texto distingue aplicação de feedback, retomada sem nova implementação e reavaliação manual. Sem chamadas ou reservas neste ajuste. [Validação](validacao-check-proximo-passo.log).

## INC-4-025 — Chaves de API expiradas (HTTP 401) ao executar curation-dedup

Estado: resolvido; categoria: provedor.

1. **OpenRouter (resolvido):** Em 01/12/2026 às 10:13:54Z, ao iniciar `curation-dedup` (candidato A, `coder-a`, `z-ai/glm-5.3` via OpenRouter, `callId` `70ef2165-9388-411c-9811-67751ee7463b`), a primeira requisição retornou HTTP 401 (`API key expired`, `invalid_token`) em 0,8s, com 0 tokens consumidos e reserva incerta de US$ 0,70. Após atualizar `OPENROUTER_API_KEY` em `harness-codex/.env`, `coder-a` retomou e passou nos cinco gates (`29fae2c8bb89a8330ec22cc6f675412280d16865`, após 1 correção automática).
2. **OpenAI (resolvido):** Em 01/12/2026 às 10:38:46Z, ao iniciar o candidato B (`coder-b`, `gpt-6.1-terra` via OpenAI direta, `callId` `61d98f78-60fd-46c5-b7d4-edb7cd29ecff`), a primeira requisição retornou HTTP 401 (`expired_secret_key`) em 0,6s, com 0 tokens consumidos e reservas incertas de US$ 0,75 (US$ 0,70 + US$ 0,05 de `response-recovery`). Após atualizar `OPENAI_API_KEY` em `harness-codex/.env`, `coder-b` completou `curation-dedup` e passou nos cinco gates de primeira (`52b76115`, 7m44s).

## INC-4-026 — Pacote v2 do julgador excedeu teto herdado de 400 mil caracteres

Estado: resolvido; categoria: harness. Em 01/12/2026 às 11:04Z, após A e B passarem nos cinco gates de `curation-dedup`, a montagem do pacote v2 de A bloqueou antes de qualquer chamada aos julgadores (`Pacote com código e Markdown excedeu 400 mil caracteres`). Causa confirmada: `judge-packet.ts` reutilizava o teto de 400.000 caracteres do pacote v1 (só código) para o pacote v2, que acrescenta ~127 mil caracteres fixos de Markdown da aplicação (83.156) e fontes oficiais (43.906). Candidato A teve 342.125 chars de código (< 400k), totalizando 469.187 chars; B totalizou 336.471 chars. Ambos os julgadores possuem janela de 1M+ tokens.

Impacto financeiro: US$ 0,00 (nenhuma inferência ou reserva adicional criada). Correção: mantido o teto de 400.000 caracteres para código (preservando v1) e ajustado o teto combinado do pacote v2 (código + Markdown + fontes oficiais) para 600.000 caracteres em `harness-unified/src/judge-packet.ts`, mantendo bloqueio explícito sem truncamento silencioso acima desse limite. Validação: `tests/judge-packet.test.ts` (5/5) e `yarn typecheck` aprovados. Próximo passo: retomar `yarn harness resume curation-dedup --non-interactive` para executar os dois julgadores sobre A e B já validados. O registro passa a 26 incidentes.

## INC-4-027 — Parecer contraditório do Haiku sobre dislike legado não reconstruível (curation-dedup B)

Estado: aberto (triado; aguardando decisão humana); categoria: julgamento. Na revisão `66b89234` de `curation-dedup` B (5/5 gates, DeepSeek aprovado, 7/7 ADRs conformes), o Haiku (`judge-b`, `anthropic/claude-haiku-5.5`) reprovou B com 1 `major` porque um dislike legado não reconstruível mantinha a hipótese oculta. Após revisão por `gpt-6.1-terra` (`7bcc21dc`) e ajuste manual autorizado pelo operador em 1 linha de assertion (`legacyFeedback.spec.ts:79`, revisão `92be2253`, 5/5 gates), o Haiku reprovou B na reavaliação (`review curation-dedup B`) pelo motivo inverso (permitir reaparecimento quando o legado não é reconstruível).

Evidências: [TRIAGEM-CURATION-DEDUP.md](TRIAGEM-CURATION-DEDUP.md) e `harness-unified/revisao-manual-curation-dedup-B.md`. Nenhuma resposta original foi editada. Para evitar loop pago sem convergência, pausaram-se novas revisões em `curation-dedup` (saldo disponível US$ 6,112387 sob teto intacto de US$ 22,972823) e seguiu-se para a tarefa independente `curation-timeline`. Em 01/12 o operador declarou empate e escolheu B; a integração está bloqueada pelo INC-4-028.

## INC-4-028 — Aceite humano sem elegibilidade dos julgadores e tarefas paralelas sobre a mesma base

Estado: aberto; categoria: harness. `accept` recusava `curation-timeline` A (sem `comparison.json`, pelo parecer inválido do Haiku, INC-4-007) e recusaria `curation-dedup` B (nenhum elegível, INC-4-027). Foi criado `yarn harness accept <tarefa> <A|B> --override-judges`, decisão humana explícita registrada como `judgeEligibilityOverridden` em `task.accepted`. Continuam exigidos: gates aprovados, revisão do candidato inalterada, worktree limpa, base da aplicação inalterada e mesmo branch. Pareceres não são editados. Teste novo; 46 testes de `runner-repairs.test.ts` e `tsc` aprovados.

Decisões do operador em 01/12/2026: `curation-timeline` A integrada (commit `8f856d8`, preferência visual por A, override registrado); `curation-dedup` declarada empate e B escolhida. O `accept` recusou com `Aplicação mudou desde os gates`, porque dedup e timeline foram implementadas em paralelo a partir da mesma base `1e8046d`.

Resolução, a pedido do operador: cherry-pick manual de B sobre `8f856d8` em worktree isolada (`curation-dedup-B-rebased`, patch aplicado sem alterações, commit `7bf32425`), seguido de **uma** mudança de asserção em `tests/e2e/saved-insights.spec.ts:123` (`toContain('association:exe:ene')` → `toMatch(/^material1-[0-9a-f]{32}$/)`), aprovada pelo operador, pois o dedup B muda o formato de `evidenceVersion` que a timeline A afirmava (commit `63496f93`). Na primeira execução do E2E, 4 testes falharam por essa asserção; na segunda, 60 passaram. Typecheck, lint, build e testes unitários (349 + 227) passaram. Integrado em `bae83cc`; aceite registrado com `judgeEligibilityOverridden` e `manualRebase`. Nenhum código de produção foi editado à mão. Intervenção manual, não atribuível ao `gpt-6.1-terra` nem ao `glm-5.3`. Sem chamadas ou reservas adicionais.

Lacuna do harness: tarefas sem dependência entre si não devem rodar em paralelo a partir da mesma base. O aceite do dedup foi registrado por script avulso, sem comando próprio.

## INC-4-029 — A apagou a própria página de detalhe e seu teste (curation-history)

Estado: aberto; categoria: aplicação (modelo). Na correção 2 (`78c54d29`), o `glm-5.3` removeu `SavedInsightDetailPage.tsx`, a rota e `SavedInsightDetailPage.test.tsx` (247 linhas) e alterou `saved-timeline-ui.test.tsx`. A proteção de testes bloqueou; `approve-tests` recusou, pois nunca autoriza remover arquivos de teste. Uma asserção trocada passou o chip de indicador removido de `GON → ERE` para `gone-factor → gone-result`, mostrando IDs crus em modo siglas. Antes: custo de US$ 0,70 estourado na primeira execução, 4 variáveis sem uso no lint e, na correção 1, E2E falhando porque o teste existente da timeline procura o botão `Detalhes:`. Sem intervenção manual. A está inelegível nesta tarefa.

**Resolução (01/12/2026, a pedido do operador, que preferiu o A pela clareza: menos números e casas decimais):** intervenção manual registrada em `harness-unified/revisao-manual-curation-history-A.md`, revisão `cf9e4b2b`. O indicador removido volta a usar a sigla guardada no snapshot em vez do ID cru; a asserção original `GON → ERE` foi restaurada; duas asserções que fixavam o ID cru (`history.spec.ts` e `saved-history.integration.spec.ts`) passaram a esperar as siglas. Os cinco gates passaram; integrado em `2696294` com `--override-judges`. Não atribuível ao `glm-5.3`. Sem chamadas pagas.

Segunda falha do harness: `approve-tests` recusava liberar um arquivo de teste criado e apagado pelo próprio candidato na tarefa, que nunca existiu na base aceita. Agora libera a remoção só de arquivos ausentes da base da tarefa (`git cat-file` em `manifest.base`) e registra `removedFiles`; remover arquivos da base aceita ou adicionar skip/todo/only continua recusado. 181 testes do harness e `tsc` aprovados.

Falha do harness encontrada aqui: `resume --gates-only` abortava com a pausa de proteção de testes do A, mesmo sem correções restantes, e nunca chegava ao B. Corrigido em `runner.ts`: com as correções esgotadas e sem revisão humana, o candidato é registrado como inelegível (com a dica de `approve-tests`) e a execução segue; antes de esgotar, a pausa continua igual. 46 testes e `tsc` aprovados, sem chamadas pagas.

## INC-4-030 — E2E estourou tempo com a CPU saturada por processo externo (curation-history)

Estado: aberto; categoria: ambiente. A correção 2 do B parou no limite de 10 min; o parcial passou em typecheck, lint, test e build, mas o E2E falhou 2 de 62 no Mobile Chrome (`indicator-management.spec.ts:20` e `daily-entry.spec.ts:37`, títulos não encontrados em 5s), em telas que a tarefa não toca. O gate de testes levou 2m52s (normal ~50s). Havia carga média 31 por um processo `serverless` do operador (PID 81907, ~390% de CPU por 20 min), não encerrado. Mesma classe do INC-4-015. Próximo passo: repetir só os gates, local, com `CI=1`. Resolvido: os gates do B passaram em 13:09 (E2E levou 3 min sob carga). O registro passa a 31 incidentes.

## INC-4-032 — Crédito da chave OpenRouter esgotado (curation-privacy A)

Estado: aberto; categoria: limite do provedor. Depois de 10m36s, 79 turnos e 94 ferramentas, o `glm-5.3` recebeu HTTP 402 ("requires more credits ... can only afford 2177 tokens", `limit_source: openrouter_credits`); o número de tokens que a chave ainda pagava caiu de 6929 para 2177 ao longo da chamada. Causa: saldo ou limite total da chave do OpenRouter esgotado, independente do teto do harness (US$ 26,282823, disponível US$ 3,30 no registro). O harness preservou o parcial e o validou: typecheck, lint, test, build e E2E aprovados para o A. Nenhuma recuperação, correção ou julgamento pago foi iniciado. Afeta o A e os dois julgadores (todos OpenRouter); o B (OpenAI direta) não. Próximo passo: você adiciona crédito ou aumenta o limite da chave; depois `yarn harness resume curation-privacy --non-interactive`. O registro passa a 32 incidentes.

## INC-4-033 — Status de ADR fora do contrato bloqueou o parecer do DeepSeek (curation-privacy)

Estado: resolvido no harness; categoria: julgamento/harness. O DeepSeek (`judge-a`) devolveu para o B `APP-004` com status `concern`, que não existe no contrato (`compliant`, `violated`, `not_applicable`, `insufficient_evidence`). A biblioteca classificou como `schema_invalid` (caso `78a8f6cf`) e a execução parou. Não é formato recuperável: é um veredito que o julgador não deu nos termos do contrato. Correção em `judge-response.ts`: um status de ADR fora do contrato vira `insufficient_evidence`, conforme a regra já documentada (omissão ou linha inválida nunca presume conformidade nem violação), mantendo a evidência original e prefixando o motivo com o status original. A ocorrência é registrada como `unknown-adr-status-as-insufficient-evidence`. Teste novo; 14 testes de `judge-response.test.ts` e `tsc` aprovados. Recuperação offline da resposta já paga: 0 chamadas, 0 reservas (caso `4fa145ab` registrado). Resultado: A aprovado e B reprovado pelo DeepSeek (1 major sobre snapshots legados reduzidos a números em modo siglas). O registro passa a 33 incidentes.

## INC-4-034 — A quebrou o bloqueio por exclusão de conta nas duas correções (curation-privacy)

Estado: registrado; categoria: aplicação (modelo). Depois de o Haiku reprovar o A (2 `major`), a correção 1 bateu no limite de US$ 0,25 e a correção 2 no de 10 min. As duas deixaram o gate de testes falhando em `firestore.rules.spec.ts:1548` e `:1579` ("Expected request to fail, but it succeeded"), e a segunda não alterou código da aplicação (parada por falta de progresso). A ficou inelegível; o B foi aceito com override (`d19f8cd`), conforme [TRIAGEM-CURATION-PRIVACY.md](TRIAGEM-CURATION-PRIVACY.md). Sem intervenção manual. O registro passa a 34 incidentes (o INC-4-033 também consta em `problems.json`).

## INC-4-031 — Majors do Haiku sem evidência ou contraditórios (curation-history B)

Estado: triado; categoria: julgamento. B passou nos cinco gates (`4abcbbc`) e o DeepSeek o aprovou. O Haiku reprovou com dois `major`: (1) sem prova de paridade entre o limite UTF-16 do cliente e o das Rules para todo Unicode, o que é falta de evidência e não uma violação demonstrada; (2) "não enfraquecer testes existentes", cuja própria descrição diz que o diff não altera testes pré-existentes. Triagem em [TRIAGEM-CURATION-HISTORY.md](TRIAGEM-CURATION-HISTORY.md). Pareceres originais preservados; o julgamento da revisão final consumiu cerca de US$ 0,30 de reserva, sem correção paga. Saldo US$ 0,98 sob o teto de US$ 23,472823.

### INC-4-007 — Reincidência em curation-timeline (Haiku sem `preference`/`reason` na raiz)

Em 01/12/2026 às 13:00Z, após A e B passarem nos cinco gates da correção 1/2 de `curation-timeline` e o DeepSeek aprovar A (reprovando B), o Haiku (`judge-b`, `callId` `ea5827c6-268f-4f56-b721-23326d433d96`, custo estimado US$ 0,227354, cobrança não conciliada) retornou JSON sintaticamente válido, mas omitiu `preference` e `reason` na raiz (`candidates[0].preference = null`, `candidates[1].preference = "A"`, sem `reason`). O `json-llm-repair` 0.1.5 classificou como `schema_invalid` e o fallback conservador manteve o bloqueio corretamente sem inventar decisão (caso `d8c39c5e874de9b09f7f7aad2c1fb838b3c7f07082c33a8e859bdcff62c94d60` preservado). Nenhuma chamada ou reserva adicional foi iniciada. Saldo disponível atual: **US$ 3,457117** sob o teto intacto de **US$ 22,972823**. Próximo passo: decisão humana (sem rodar `resume`/`revise`/`review` antes de definir se deseja repetir o julgamento do Haiku ou testar A e B no preview). O registro mantém 27 incidentes.
