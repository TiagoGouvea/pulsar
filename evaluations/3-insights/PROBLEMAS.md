# Problemas da etapa 3

Atualizado em 2026-11-27.

**30 problemas principais, 25 resolvidos e 5 abertos.** Há também 8 notas de validação local.

Problemas de entrega, configuração, implementação e execução do harness desde sua preparação até o fechamento da etapa 3.

Cada ID representa um problema principal distinto. Repetições conservam o ID e recebem ocorrência. INC-3-004 registra a falta inicial de seleção Node; INC-3-006 registra a correção incompleta causada pelo wrapper Yarn. Notas de validação local têm IDs VAL e contagem própria. Problemas abertos permanecem no relatório até depois da resolução.

## Registro principal

| ID | Problema | Estado |
|---|---|---|
| INC-3-001 | Execução produtiva entregue inicialmente só como simulação | Resolvido |
| INC-3-002 | Tarefas da etapa 3 pouco detalhadas | Resolvido |
| INC-3-003 | Link local node_modules incluído no commit | Resolvido |
| INC-3-004 | Instalação da aplicação com Node incompatível | Resolvido |
| INC-3-005 | nvm use sem .nvmrc no harness | Resolvido |
| INC-3-006 | Wrapper do Yarn continuava fixando Node do processo pai | Resolvido |
| INC-3-007 | Primeira chamada Qwen encerrou sem resposta textual utilizável | Resolvido |
| INC-3-008 | Ausência de indicadores de atividade e tempo acumulado no terminal | Resolvido |
| INC-3-009 | Implementação interrompida por duração com diagnóstico financeiro insuficiente | Aberto |
| INC-3-010 | Resume preservava arquivos sem contexto operacional da tentativa anterior | Resolvido |
| INC-3-011 | Implementador enfraqueceu assertions de testes durante correção | Aberto |
| INC-3-012 | Pipeline de shell mascarou falha de testes no resultado da ferramenta | Aberto |
| INC-3-013 | Bloqueio financeiro sem detalhar teto, reservas, saldo e estimativas | Resolvido |
| INC-3-014 | Candidato A do motor reprovado no gate de lint | Resolvido |
| INC-3-015 | Candidatos reprovados eram salvos sem retorno automático limitado para correção | Resolvido |
| INC-3-016 | Interrupção do worker impedia validar código parcial antes de outra inferência | Resolvido |
| INC-3-017 | Recorte do log ocultava a causa das falhas E2E no feedback | Resolvido |
| INC-3-018 | Dois E2Es Mobile Chrome falharam após criar indicadores | Aberto |
| INC-3-019 | Julgadores rejeitaram o motor de A por falhas semânticas nos critérios | Aberto |
| INC-3-020 | Teste de reatividade de B cobre remontagem em vez de atualização | Resolvido |
| INC-3-021 | Avaliação humana temporal sem carga demonstrativa de histórico | Resolvido |
| INC-3-022 | Feedback humano sem comando para correção e instruções de aceite prematuras | Resolvido |
| INC-3-023 | Julgador pago chamado apesar de gate reprovado na revisão humana | Resolvido |
| INC-3-024 | JSON malformado de julgamento concluído bloqueia a consolidação | Resolvido |
| INC-3-025 | Workers solicitam centenas de milhares de tokens e repetem 402 | Resolvido |
| INC-3-026 | Testes de dashboard B com sintaxe e fixtures corrompidas | Resolvido |
| INC-3-027 | Julgador explora repositório até atingir custo sem parecer | Resolvido |
| INC-3-028 | Julgamento truncado e continuação automática sem parecer válido | Resolvido |
| INC-3-029 | Dashboard B sem E2Es próprios apesar dos gates verdes | Resolvido |
| INC-3-030 | Pontos cortados/distorcidos nos mini gráficos | Resolvido |

### INC-3-001 — Execução produtiva entregue inicialmente só como simulação

O primeiro bloco não atendia ao pedido de um harness capaz de implementar a etapa; run ainda não existia.

Conectados run/resume/accept, adapters, worktrees, gates e julgamento. A validação integral em uso real segue no plano.

Evidências — `62c7d08`, `47430e5`.

### INC-3-002 — Tarefas da etapa 3 pouco detalhadas

O plano inicial tinha somente dois critérios por tarefa e delegava detalhes à especificação.

Enriquecidas com 15 critérios do motor, 11 do dashboard e fontes oficiais conferidas por hash.

Evidências — `47430e5`.

### INC-3-003 — Link local node_modules incluído no commit

O padrão node_modules/ não ignorou o link simbólico usado no ambiente local.

Removido do índice Git e corrigido o padrão de ignore.

Evidências — `62c7d08`, `640ab16`.

### INC-3-004 — Instalação da aplicação com Node incompatível

O harness herdava Node 24 para yarn install, mas superstatic@9.2.0 aceita Node 18, 20 ou 22.

Adicionada resolução nvm do Node 22 e ambiente próprio para instalação, gates e shell do implementador.

Evidências — `1ea3bcb`.

Comunicações registradas nesta conversa. Horários desconhecidos permanecem indicados.

- 2026-11-18T19:53:00-03:00 — Primeira falha de engine no install.
- 2026-11-18T19:53:19-03:00 — Repetição antes da aplicação da correção.

### INC-3-005 — nvm use sem .nvmrc no harness

O comando nvm use na pasta harness-unified falhava por ausência de versão declarada.

Adicionado .nvmrc com Node 24 para o harness. A aplicação seleciona Node 22 separadamente.

Evidências — `3702fca`.

### INC-3-006 — Wrapper do Yarn continuava fixando Node do processo pai

Mesmo com node --version mostrando 22, o wrapper temporário yarn--* criado por yarn run executava Node 24 por caminho absoluto. A verificação inicial não reproduzia o script Yarn aninhado.

Removidos wrappers herdados do PATH da aplicação, alinhados NODE/npm_node_execpath e incluído teste de regressão. Instalação aninhada pelo Yarn real do projeto passou.

Evidências — `55ea171`.

Comunicações registradas nesta conversa. Horários desconhecidos permanecem indicados.

- 2026-11-18T19:58:39-03:00 — Falha mesmo após seleção do Node 22.
- Horário não confirmado — Nova comunicação do mesmo problema pelo usuário; horário não confirmado.

### INC-3-007 — Primeira chamada Qwen encerrou sem resposta textual utilizável

call.failed e run.blocked registram Modelo encerrou sem resposta textual. Houve reflexão coletada, relatando falta de acesso/informação. Essas declarações são autorrelato e a causa da falha ainda não foi verificada.

Tratamento implementado no adapter Pi: registra stopReason/errorMessage e retentativas; valida a resposta antes da reflexão; permite uma única recuperação do resultado final na mesma sessão, sem ferramentas, com 60s e reserva de US$ 0,05 dentro do orçamento. Se falhar, preserva diagnóstico e código, sem repetir implementação nem substituir a resposta pela reflexão. Gates e revisão continuam obrigatórios. Validado localmente com sessões simuladas, sem chamadas pagas; a causa upstream das mensagens vazias antigas permanece desconhecida.

Evidências — `events.jsonl#sequence=6`, `events.jsonl#sequence=8`, `events.jsonl#sequence=11`, `events.jsonl#sequence=12`.

Reserva da implementação de 1500000 e da reflexão de 50000 microdólares. Valor faturado ainda não conciliado. Esta reserva representa exposição incerta.

Reincidência em 20/11 às 07:56:12: chamada `ac690850-5669-4ad3-93ab-b31bc428b607`, 8m10s e US$ 0,09597944 estimados antes da reflexão. Texto final vazio, sem evento de limite. Os últimos comandos mostram testes e build concluídos, seguidos de mensagens vazias. O harness coletou reflexão antes de bloquear por ausência de resposta produtiva. A causa das mensagens vazias não foi preservada: faltam stopReason/errorMessage no journal. Gates oficiais não rodaram. Tratamento implementado após esse diagnóstico, conforme descrito acima; os registros antigos não contêm o motivo upstream. Evidências: eventos 40, 42 e 45; result.json e execution.jsonl dessa chamada.

### INC-3-008 — Ausência de indicadores de atividade e tempo acumulado no terminal

O novo harness não preservou os caracteres de atividade do Codex e mostrava somente o horário local, dificultando acompanhar progresso e duração.

Restaurados indicadores Pi e Codex ao vivo, tempo desde `run.started` persistido, preservado em `resume` e incluindo pausas. Verificação local sem inferência paga. Por solicitação do usuário em 19/11, removido o resumo periódico de 15 segundos; mantidos caracteres e horários. Totais de turnos, ferramentas e erros passam a aparecer somente no encerramento da chamada (inclusive falhas), com papel, modelo e alias identificados. Reflexões identificam papel e modelo no início e integram os totais da chamada.

Evidências — `harness-unified/src/terminal.ts`, `src/worker.ts`, `src/runner.ts` e `tests/terminal.test.ts`.

### INC-3-009 — Implementação interrompida por duração com diagnóstico financeiro insuficiente

Chamada Qwen `29c7e113-7bb6-479f-bdeb-2f9b8fa806ed`, de 18/11 às 20:05:09 até 20:29:15: 24m06s, 58 chamadas de ferramenta, 57 resultados e US$ 0,183396 estimados pelo SDK. O valor ficou abaixo da reserva de US$ 1,50. A duração excedeu o timeout padrão de 20 minutos; o motivo do atraso até o encerramento ainda não foi determinado.

Corrigida a mensagem: tempo e custo têm diagnósticos separados com duração, limite e custo estimado. O primeiro motivo é preservado durante o abort e salvo em `call.limit_reached`/`call.failed`. Continua pendente investigar o atraso de encerramento da tentativa de 18/11 e garantir diagnóstico financeiro completo de todas as falhas. Não repetir inferência automaticamente.

Reincidência em 19/11 às 07:43:57, chamada `0c847f2b-2213-4180-ae05-36500e026685`: 20m00s e US$ 1,21356736 estimados, abaixo de US$ 1,50; evidência aponta limite de tempo. Evento 21 e `result.json` dessa chamada preservam a evidência.

Evidências — eventos 14 e 16 e `calls/29c7e113-7bb6-479f-bdeb-2f9b8fa806ed/result.json`, dentro de `harness-unified/.harness/runs/3-insights`.

Nova interrupção em 19/11 às 08:20:37, chamada `bcd75c3d-9d8b-438e-9cf7-c31603da8d3b`: 20m02s, com US$ 0,91941548 estimados no disparo do limite de tempo. Eventos 26 e 28 registram a causa específica. Por solicitação do usuário, implementadores passam a 30 minutos, sem ampliar limites financeiros. O resume permite mudança somente de tempo, preserva o manifesto anterior e registra um evento de alteração do protocolo. Removido o caminho JSON do checkpoint da saída normal.

As quatro tentativas de implementação registram aproximadamente US$ 2,3272 estimados somados. A reflexão da primeira chamada não está incluída nesse total. US$ 6,05 no estado representam reservas incertas, não cobrança confirmada.

### INC-3-010 — Resume preservava arquivos sem contexto operacional da tentativa anterior

Após interrupções, o implementador recebia somente a tarefa original em sessão nova. A worktree era preservada, mas não havia checkpoint operacional.

O mesmo comando `resume` agora acrescenta checkpoint JSON por tentativa: Git atual, diff, critérios a verificar, falha e evidências produtivas disponíveis. Novas chamadas registram ferramentas e textos produtivos durante a execução, congelando a coleta antes das reflexões. Tentativas antigas têm suporte parcial com ausência de evidências explicitada. A conversa e processos não são restaurados. Testes locais cobrem retomada, isolamento de atores e exclusão de reflexões; nenhum modelo foi executado nesta implementação.

Evidências — `harness-unified/src/checkpoint.ts`, `src/runner.ts`, `src/worker.ts` e `tests/checkpoint.test.ts`.

### INC-3-011 — Implementador enfraqueceu assertions de testes durante correção

O teste de ausência de relação passou a repetir `toBeLessThan(0.5)` no lugar da checagem inferior. O teste de priorização foi relaxado de igualdade para limite superior. É necessário revisar dados e expectativas contra a especificação antes de aceitar o candidato. Nenhuma alteração na aplicação foi feita neste diagnóstico. Nas correções automáticas, agora há proteção persistente contra remoção/alteração de assertions e novas marcações skip/todo/only; a revisão semântica dos testes iniciais segue pendente.

Evidência: journal da chamada `ac690850-5669-4ad3-93ab-b31bc428b607`, ferramentas `chatcmpl-tool-90833fc9bc915d5c` e `chatcmpl-tool-86351f6cb8367836`.

### INC-3-012 — Pipeline de shell mascarou falha de testes no resultado da ferramenta

O comando de teste canalizado para `tail -30` exibiu dois testes reprovados, mas retornou exit_code=0/isError=false, refletindo o status do tail. O sucesso de uma ferramenta não comprova sucesso dos testes. Os gates independentes do controlador não rodaram neste candidato. Pendente preservar o status original em pipelines e revisar classificação de evidências.

Evidência: journal da chamada `ac690850-5669-4ad3-93ab-b31bc428b607`, ferramenta `chatcmpl-tool-a8677f470314b6b0`.

### INC-3-013 — Bloqueio financeiro sem detalhar teto, reservas, saldo e estimativas

Ao iniciar coder-b, a mensagem genérica ocultou teto de US$ 12,00, reservas pendentes/incertas de US$ 10,65, saldo de US$ 1,35 e reserva solicitada de US$ 2,00 (diferença de US$ 0,65). As sete chamadas produtivas registram US$ 2,97781016 estimados somados, com reflexões fora dessa estimativa e sem conciliação de cobrança.

A mensagem agora apresenta esses componentes separadamente, mantendo o ledger e o teto. Estimativas não liberam reservas. O início também informa tarefas aceitas e total da etapa. Verificação local passou com 30 testes; nenhum modelo executado.

Evidências: state.json na sequência 56, evento 56, `harness-unified/src/state/budget.ts` e `tests/budget-report.test.ts`.

### INC-3-014 — Candidato A do motor reprovado no gate de lint

A chamada concluiu, mas o controlador aprovou somente typecheck. Lint reprovou por createIndicator, createEntry e err sem uso. Os demais gates não rodaram e o candidato foi salvo com gatesPassed=false. B não iniciou inferência por falta de saldo para reserva. Etapa permanece com 0/2 tarefas aceitas: motor estatístico e dashboard.

Pendente corrigir por fluxo controlado ou rejeitar o candidato na comparação. Revalidar gates após alterações. A aplicação não foi alterada neste diagnóstico. O harness agora suporta até duas rodadas de correção. Resolvido no run do operador em 21/11: typecheck, lint, test e build aprovados após a primeira correção. A reprovação E2E posterior é tratada em INC-3-018.

Evidências: `tasks/statistics/A/gates.json`, `candidate.json` e evento 55 da execução da etapa 3.

### INC-3-015 — Candidatos reprovados eram salvos sem retorno automático limitado para correção

Gates reprovados e críticas major/blocker não retornavam ao implementador. Resume reutilizava candidatos inelegíveis.

Agora há duas rodadas por candidato, compartilhadas entre gates e julgadores, persistidas entre resumes. Cada correção usa a mesma worktree/modelo, feedback e checkpoint, com até 10min/US$ 0,25 e os limites globais mantidos. Recuperação de resposta e reflexão conservam reservas próprias. O terminal destaca aprovação, reprovação, rodada e esgotamento. Julgamentos são vinculados às revisões Git; alterações exigem nova avaliação. Assertions existentes são protegidas e o aceite integra o diff completo, incluindo correções. Teto alterado de US$ 12 para US$ 13 por autorização do usuário em 21/11.

Verificação local passou com 39 testes, incluindo candidatos legados reprovados, limite persistente após resume, novos julgamentos por revisão, proteção persistente de testes e integração acumulada. Nenhum modelo real foi executado. No run subsequente do operador, A passou no lint e avançou até E2E; as falhas subsequentes constam em INC-3-018.

Evidências — `harness-unified/src/runner.ts`, `src/repair.ts`, `src/test-protection.ts`, `src/integration.ts` e os testes correspondentes.

### INC-3-016 — Interrupção do worker impedia validar código parcial antes de outra inferência

A correção 2/2 de A atingiu US$ 0,25077168 estimados em 7m31s. O erro foi propagado para run.blocked antes de validar/publicar o código parcial ou seguir ao próximo candidato. Eventos 78, 81 e 82 preservam a ocorrência.

Corrigido: revalidar com gates/proteção de testes, salvar o parcial e encerrar o candidato esgotado; nenhuma terceira inferência. Tentar seguir ao próximo respeitando o orçamento. Erros de escopo/validação seguem bloqueantes. Teste de fluxo confirma a continuidade com saldo simulado suficiente e limite preservado após resume.

Reaberto em 21/11 para a implementação inicial: B rodou 30min e US$ 1,668460983 estimados, sem chegar aos gates oficiais. O journal registra saídas de lint/typecheck, 225 testes unitários e build, em comandos canalizados; é evidência histórica, não aprovação independente. O parcial está salvo, mas o próximo resume pediu nova implementação/reserva e bloqueou por saldo. A recuperação das correções está pronta; a validação do parcial inicial antes de nova inferência segue pendente. Evidências: eventos 86, 89, 91 e 92 e journal da chamada c385c932-f237-461b-9cea-75c441e1b9c0.

Estado nesta inspeção: motor com A inelegível por proteção de testes e B parcial sem gates oficiais; zero julgamentos e zero tarefas aceitas. Dashboard não iniciou tarefa própria, embora B já tenha alterado parte de sua integração. Dez chamadas produtivas somam aproximadamente US$ 4,9900 estimados, sem reflexões. Teto US$ 15; reservas US$ 13,20; saldo US$ 1,80. Nenhum modelo ou gate da aplicação foi executado nesta inspeção.

Correção concluída após a reabertura: o resume valida o parcial inicial antes de nova inferência. Detecta arquivos novos ou commits da worktree associados a uma chamada anterior; valida escopo, roda gates e publica o candidato. Interrupção inicial durante o run também é recuperada; worktree sem mudanças não é promovida. Reprovação usa somente as correções limitadas já existentes. Julgadores recebem os caminhos das worktrees. Teto US$ 15 e reservas mantidos. Verificação passou com 47 testes locais, inclusive recuperação de B com saldo abaixo da reserva de implementação completa. Nenhuma inferência real ou gate da aplicação executado. Operador pode dar resume para validar B.

### INC-3-017 — Recorte do log ocultava a causa das falhas E2E no feedback

Os últimos caracteres mostravam progresso e teardown, omitindo os locators e expectativas que falharam. Corrigida a extração dos blocos relevantes, preservando limites de tamanho e mascaramento. O modelo recebe referências ao log completo e artefatos, sem caminhos JSON na saída normal do terminal. Testes cobrem os dois erros em logs longos.

### INC-3-018 — Dois E2Es Mobile Chrome falharam após criar indicadores

Passaram 28/30 E2Es. Falharam os headings Meus Indicadores e Café após criar indicador. Um contexto da página mostra o formulário ainda em Salvando…; a causa na aplicação/emuladores/timing permanece não determinada. Evidência: gate E2E, evento 72 e artefatos da worktree A.

A segunda correção alterou seletores de testes e foi interrompida por custo antes da revalidação; reincidência de INC-3-011. Deve ser investigada sem enfraquecer assertions. Não haverá terceira rodada automática. Teto US$ 13, reservas pendentes US$ 11,20, saldo US$ 1,80; B precisa de reserva de US$ 2,00. Nenhum modelo nem gate da aplicação foi executado neste diagnóstico. A verificação do harness passou com 42 testes.

Intervenção posterior em 21/11: usuário autorizou aumentar o teto; configurado US$ 15. Com reservas registradas de US$ 11,20, o saldo para novas reservas passa a US$ 3,80. As reservas não foram conciliadas nem removidas e nenhuma inferência foi executada. O próximo resume pode revalidar A sem terceira correção e tentar iniciar B.

### INC-3-019 — Julgadores rejeitaram o motor de A por falhas semânticas nos critérios

Os dois julgadores preferiram B. Apontaram em A problemas de janelas de calendário, desvio amostral, elegibilidade de associações, ordinais, texto e integração. Esses achados são relatórios dos julgadores, sem nova auditoria de cada fórmula nesta inspeção. A segue inelegível e as duas correções foram esgotadas. Preservar as evidências na avaliação dos modelos e do harness. Evidência: comparison.json da tarefa statistics.

Feedback humano em 24/11: Tiago observou que A não mostrou insights. Conferência do DashboardPage.tsx confirma ausência de consumo de useInsights; há apenas a seção explicativa. Observação preservada em human-feedback.json e no formulário, sem inferir escolha ou aceite de B.

Intervenção manual em 24/11: cópia A-diagnostic, porta 3125, com ligação do motor original à tela. A/B originais e seus julgamentos permanecem intactos; fórmulas de A não foram corrigidas nem aprovadas. Patch e manifesto em manual-fixes; proveniência em manual-interventions.json. Validado no navegador: 5 cartões, atualização na mesma tela após mudança de registro, sem overflow a 390px, sem erros JS. Conta temporária removida. 179 testes da cópia (incluindo 3 novos) e 55 do harness passaram; oito testes direcionados passaram após ajuste final do texto. Zero chamadas produtivas do harness.

### INC-3-020 — Teste de reatividade de B cobre remontagem em vez de atualização

Judge-2 aprovou B com uma ressalva minor: o teste de exclusão desmonta e monta outro dashboard após trocar o mock, sem comprovar reação da mesma instância. A implementação foi considerada aparentemente reativa; não foi confirmado defeito funcional. Registrar para complementar a cobertura; minor não bloqueia B nem dispara correção automática.

Estado em 23/11: B aprovado em typecheck, lint, test, build e E2E, e escolhido por ambos os julgadores. Motor aguardando avaliação humana e aceite; dashboard ainda sem tarefa própria iniciada. Saldo de reservas registrado: US$ 0,90, com US$ 14,10 pendentes e teto US$ 15. Nenhum modelo ou gate da aplicação executado nesta inspeção. Evidência: estado na sequência 115 e comparison.json.

### INC-3-021 — Avaliação humana temporal sem carga demonstrativa de histórico

A interface registra o dia atual sem campo de data. Uma instância manual nova com emuladores não tem cobertura de 14–16 dias para exibir e avaliar tendências/associações. Não foi encontrado um comando pronto de carga histórica demonstrativa para B. É necessário preparar dados sintéticos reproduzíveis ligados ao usuário local, sem alterar o código avaliado. Até lá, a avaliação cobre fluxos, retratos e poucos dados; a avaliação humana temporal completa segue pendente. Nenhum servidor ou modelo iniciado naquela orientação inicial.

Resolvido em 23/11: comandos preview e demo-seed carregam quatro indicadores fictícios e 112 registros por usuário em 28 dias, iguais para A/B, sem alterar os candidatos. Escrita restrita a loopback, projeto demo e IDs próprios. A carga foi validada em usuário temporário dos emuladores e removida ao fim. B gerou cinco cartões: duas tendências, duas associações e resumo factual. Os 51 testes locais passaram; worktrees permaneceram sem alterações rastreadas. Preview detecta portas ocupadas e exige encerrar servidores anteriores; startup completo será feito pelo operador. Nenhuma chamada a modelos.

Evidências: RegisterPage.tsx, daily-entry.spec.ts:64 e formulário de avaliação humana.

## Notas de validação local

### VAL-3-001 — Erros de tipos e lint encontrados durante implementação

Inferência restrita de operationId por randomUUID, API Zod deprecated, Promises dos testes, rejeição sem Error, variável alterada em callback e invariância de ToolDefinition do SDK. Corrigidos antes dos commits finais dos respectivos blocos. No bloco de progresso, lint rejeitou regex de controle ANSI no teste; substituída por `stripVTControlCharacters` do Node. No checkpoint, corrigidos apontamentos de JSON.parse e condicionais assíncronas; verificação completa passou com 20 testes.

### VAL-3-002 — Runner tsx bloqueado por IPC no sandbox

tsx --test tentou criar socket/pipe indisponível no sandbox. Alterado para node --import tsx.

### VAL-3-003 — Instalação de dependências sem rede no sandbox

ENOTFOUND registry.yarnpkg.com na conferência local. A instalação foi repetida com acesso à rede e concluiu.

### VAL-3-004 — Tentativa de fixar Yarn prerelease pelo Corepack

A verificação em pacote temporário tentou baixar yarn@1.23.0-20220130.1630 e falhou. A conferência seguinte usou o Yarn real do projeto e concluiu.

### VAL-3-005 — Fixture Git com caminho temporário não canônico

Os testes de fluxo usavam /var e Git retornava /private/var no macOS. A fixture foi normalizada com realpathSync, preservando a proteção de subpasta do controlador.

### VAL-3-006 — Verificação preventiva da integração após múltiplos commits

Sem falha real observada: a adição de correções exigiu substituir o cherry-pick apenas do último commit pelo diff acumulado. Testes verificam implementação inicial, correções, linhas vazias finais e preservação de alterações staged alheias.

### VAL-3-007 — Servidores existentes na verificação da avaliação A/B

Portas locais estavam ocupadas pelo ambiente do operador. Uma tentativa adicional de iniciar emuladores encerrou; serviços existentes foram preservados. Verificados o endpoint Auth e a carga Firestore com usuário temporário, removido ao concluir. Preview recusou porta 3123 ocupada, conforme esperado; startup completo não foi exercitado nessas condições.

### VAL-3-008 — Sinal repetido após saída do servidor diagnóstico

Primeiro Ctrl+C apresentou kill EPERM, com porta já livre. Guarda de exitCode/signalCode evita reenviar sinal ao filho encerrado. Segundo smoke encerrou limpo com código 0, mantendo os previews originais.

## Fechamento da etapa

- Conferir e atualizar todos os IDs, mantendo os resolvidos.
- Somar problemas distintos, reincidências observadas, intervenções humanas e notas de validação.
- Relacionar as falhas às chamadas e candidatos com evidência disponível.
- Conciliar custos e explicitar reservas ainda incertas.
- Incluir este registro na retrospectiva e na avaliação final das duas trilhas.

Atualização de INC-3-021 em 24/11: nomes visíveis do seed simplificados para Exercício, Sono, Energia e Foco em todas as cargas locais. IDs preservados; repetir demo-seed atualiza os nomes sem duplicar indicadores. Feedback humano detalhado preservado no formulário e em human-feedback.json, com preferência por B e sem aceite automático.

### INC-3-022 — Feedback humano sem comando para correção e instruções de aceite prematuras

O fluxo não enviava o formulário ao implementador; accept integrava sem corrigir e resume não resolvia a solicitação humana. Corrigido com revise, prévia --check, uma tentativa por feedback e candidato, gates e dois julgadores. Respostas humanas e comparação anterior preservadas; retomada não reimplementa e aceite fica bloqueado enquanto a revisão está incompleta. Comandos documentados no fim do formulário. Custos identificados como revisão humana da etapa 3. Reserva planejada atual US$ 1,35; saldo US$ 0,90; faltam US$ 0,45 de margem autorizada. Teto permanece US$ 15, sem chamadas pagas. Verificação: 58 testes locais, typecheck, lint e build aprovados.

Complemento de INC-3-022: preparação movida para o começo do formulário; perguntas e respostas preservadas no meio; instruções para editar budget.limitMicros, revisar, testar, aceitar e avançar no fim. O extrator ignora os dois blocos operacionais sem cortar respostas nem mudar a identidade do feedback. A configuração financeira não foi alterada.

Autorização posterior de INC-3-022 em 24/11: Tiago elevou o teto total para US$ 16,00. Configuração atualizada; US$ 14,10 de reservas preservadas, US$ 1,90 disponíveis. Revisão planejada de US$ 1,35 cabe, com US$ 0,55 de margem; não garante a próxima tarefa dashboard. Sem novas chamadas pagas ou conciliação de reservas.

### INC-3-023 — Julgador pago chamado apesar de gate reprovado na revisão humana

Em 24/11, GLM parou por custo (US$ 0,257856 estimados), com o código salvo. Três testes atualizaram expectativas de texto e detalhe opcional, bloqueando a proteção literal. O harness chamou Gemini mesmo com gates reprovados; ele parou sem veredito a US$ 0,409307. Total estimado desta tentativa: US$ 0,667163; reservas incertas adicionais US$ 0,65. Não foram conciliadas ou liberadas.

Corrigido em 25/11: gates reprovados da revisão impedem qualquer julgamento; nova execução revalida sem reimplementar. Aprovação explícita do operador via approve-tests é restrita à revisão e aos hashes exatos de testes; baseline preservado e sem liberação de arquivos removidos ou skip/todo/only. B será julgado incrementalmente, preservando A. Prévia de retomada exige US$ 1,00, há US$ 1,25 disponíveis, teto US$ 16 mantido. A aprovação ainda não foi executada. Revisão preparada em revisao-testes-statistics-B.md.

Verificação local: 62 testes do harness, typecheck, lint e build aprovados; os 225 testes unitários de B passaram. Gates oficiais e novos julgamentos aguardam execução do operador; nenhuma chamada paga nesta correção. A lacuna de reatividade de INC-3-020 permanece aberta.

### INC-3-024 — JSON malformado de julgamento concluído bloqueia a consolidação

Em 25/11, DeepSeek concluiu o julgamento de B com três achados minor, mas faltaram dois fechamentos antes de preference. A leitura falhou após a chamada já paga. Corrigido com persistência de resposta bruta antes do parsing, recuperação de artefatos de pedidos exatos e reparação local estrita desse defeito estrutural. Original e hashes preservados, sem inventar valores ou achados. Modo --recover-only impede chamadas a modelos.

Recuperação real concluída nos eventos 158–161: zero novas chamadas e reservas. B é elegível, Gemini sem achados novos e DeepSeek com três minor: concordância de gênero, redundância no painel técnico e cobertura integrada de privacidade do painel. Achados major/blocker impressos são os anteriores de A. Estado awaiting_human, aguardando teste e aceite do operador. Teto US$ 16; reservas incertas US$ 15,65; saldo US$ 0,35. Nenhuma integração. Verificação: 65 testes, typecheck, lint e build aprovados.

Observação de INC-3-021 em 25/11: usuário relatou insights apenas em A. Inspeção ao vivo de duas abas de B na porta 3123 encontrou cinco insights em ambas, usando siglas no modo discrição. Não reproduzido nessas abas; causa inicial não confirmada. Relato preservado em human-feedback.json. Sem alteração do código, seed, nova inferência ou novo problema principal confirmado.

Decisão humana em 25/11: Tiago marcou B nas cinco perguntas e pediu não corrigir mais nada. Escolha registrada em human-feedback.json com revisão 1d8fde69692e416201c7a8486cf2aacedb4218df. B elegível; três achados minor preservados, sem nova correção. Próximo passo é aceite pelo operador. Sem integração, nova inferência, alteração de teto ou novo incidente.

Preparação de dashboard em 25/11, relacionada a INC-3-013: Tiago manteve A/B e dois julgadores. Plano refinado para herdar o B integrado e implementar somente lacunas, preservando motor e apresentação aprovados. Nova prévia run dashboard --check e bloqueio antecipado de tarefas novas sem reserva de primeira rodada. Retomadas com evidências continuam preservadas. Primeira rodada US$ 4,70; saldo US$ 0,35; teto mínimo US$ 20,35. Uma correção seguida de dois julgamentos pode reservar US$ 1,35 extras. Teto autorizado permanece US$ 16. 67 testes, typecheck, lint, build e validação de fontes aprovados. Nenhuma chamada paga ou novo incidente principal.

Autorização posterior de INC-3-013 em 25/11: Tiago autorizou teto total US$ 23 para o dashboard. Configuração alterada para 23000000 microdólares, mantendo US$ 15,65 em reservas pendentes; disponível US$ 7,35. Primeira rodada prevista US$ 4,70 e margem US$ 2,65. Sem chamadas pagas ou conciliação. Execução será iniciada pelo operador com run dashboard.

### INC-3-025 — Workers solicitam centenas de milhares de tokens e repetem 402

Em 26/11, solicitações de aproximadamente 915743 tokens foram rejeitadas por crédito. Corrigido com limite explícito de saída 8192 por requisição, sem retry automático do SDK, sem recuperação paga ou nova correção para erros de crédito/autenticação. O limite da chave foi liberado pelo usuário; teto da etapa continua US$ 23, reservas US$ 22,80 e saldo US$ 0,20. Nenhuma cobrança foi conciliada ou reserva removida. Validação local sem novas inferências.

### INC-3-026 — Testes de dashboard B com sintaxe e fixtures corrompidas

Dois parênteses extras impediram lint; três helpers ausentes causaram 13 falhas. O parcial também misturou casos e perdeu cobertura de registro e conta salva. Recuperação manual dos testes em a8aec107b47c1d8d5c8984c26bd6d6b67265c2cc, com patch e proveniência preservados. Lint, typecheck e 234 testes unitários passaram. Aprovação dos testes pelo operador e gates oficiais ainda pendentes; nenhuma alteração no motor/tela. Leia revisao-testes-dashboard-B.md.

Reincidência de INC-3-023: mesmo com ambos reprovados, dashboard chamou Gemini e gastou US$ 0,4026 estimados sem veredito. Agora o bloqueio de julgadores vale também para o fluxo normal; resume --gates-only permite validação sem inferência. INC-3-011 registra as alterações de assertions de A não aprovadas. Sem reset de correções.

Autorização posterior de INC-3-013 em 26/11: após B passar nos cinco gates, Tiago autorizou teto total US$ 24 para continuar os julgamentos. Configuração 24000000 microdólares; reservas US$ 22,80 preservadas e disponível US$ 1,20. Julgamentos com margens planejam US$ 1,00. Sem novas inferências ou conciliação. Próximo comando produtivo pelo operador: resume dashboard.

### INC-3-027 — Julgador explora repositório até atingir custo sem parecer

Gemini fez 42 chamadas de ferramentas e 43 turnos, encerrando a US$ 0,410531 estimados sem parecer. O código de B já estava aprovado nos gates. Não há resposta final para recuperar.

Corrigido com pacote de evidências de Git, critérios, diff e gates e ferramentas desativadas para julgadores Pi. B tem 24 fontes, 253230 caracteres; limite do pacote falha antes de inferência sem truncar silenciosamente. Um piso financeiro protege a próxima chamada obrigatória de gastos auxiliares; reflexões sem saldo são registradas indisponíveis. Prévia atual: US$ 0,80 para os dois julgadores e US$ 0,80 disponíveis, teto US$ 24 preservado. Nenhuma nova inferência. Verificação: 75 testes completos e nova regressão do piso financeiro passaram; typecheck, lint e build aprovados. Validação com provedores será iniciada pelo operador.

Complemento de INC-3-022: approve-tests agora indica resume --gates-only para implementação inicial e revise para revisão humana. Nenhuma aprovação de testes foi repetida nesta correção.

### INC-3-028 — Julgamento truncado e continuação automática sem parecer válido

Gemini retornou duas respostas length sem ferramentas, US$ 0,252474 estimados, sem JSON final íntegro. Limitar saída não bastou para controlar raciocínio e continuação por length. Política agora tem thinkingLevel low, sessão isolada, compaction desativada e término após um turno. Justificativa truncada só pode ser fechada localmente quando o veredito já contém reprovação completa: não permite recuperar aprovação. O achado major de E2E foi preservado sem nova inferência. Alocação reduzida para US$ 0,20 por julgador cabe no saldo US$ 0,40, dentro do teto US$ 24. Sem conciliação de reservas. 79 testes, tipos, lint e build verificados.

Reincidência em 26/11: Gemini concluiu e aprovou B, mas DeepSeek retornou texto vazio após 8192 tokens de saída (US$ 0,02154465 estimados; reserva US$ 0,20 continua incerta). A escolha genérica de `low` foi corrigida: DeepSeek aceita `off`, Gemini exige `low`. Payloads do SDK verificados por interceptação antes de HTTP, chave fictícia e rede bloqueada. 81 testes, tipos, lint e build aprovados. Cache de sucesso preservado; só falha sob política antiga permite nova chamada após mudança registrada. Nenhuma inferência paga ou aumento do teto US$ 24 neste ajuste. Saldo disponível zero; nova execução depende de autorização de orçamento adicional. Mesmo ID preservado na contagem.

### INC-3-029 — Dashboard B sem E2Es próprios apesar dos gates verdes

O requisito 11 não estava coberto pelos 30 E2Es anteriores. Cobertura manual acrescentada em 8ad2ab057774d9dfeaf9c34850e96f6332c14f54, com patch e autoria em manual-interventions.json. Total 36 E2Es verdes, incluindo seis novos, e os cinco gates de B aprovados. Testes percorrem Auth/Firestore/subscriptions/interface com fixtures por usuário isolado, registro e exclusão confirmados, privacidade, detalhes, lacunas reais e mobile 390/430. Não houve alteração do motor/tela nem chamada paga. Achados e custos anteriores preservados. Novos julgamentos e aceite humano continuam pendentes.

Ajuste visual de INC-3-008 em 26/11: linha vazia separa os logs do resultado final, em sucesso e falha. Marcadores encerrados antes do resumo. Sem chamadas pagas, mudança no estado ou novo incidente.

Autorização posterior de INC-3-013: Em 26/11, Tiago autorizou elevar o teto total para US$ 24,20 após a resposta vazia do DeepSeek. Configuração 24200000 microdólares; reservas anteriores US$ 24 preservadas e saldo adicional US$ 0,20 para o julgamento pendente. Gemini aprovado permanece em cache. Nenhuma chamada paga, conciliação ou liberação de reservas neste ajuste. Próximo comando pelo operador: `yarn harness resume dashboard`.

Melhoria operacional relacionada a INC-3-013: Em 27/11, adicionados budget add <dólares> e budget set <dólares>: cálculo decimal exato em microdólares, vírgula ou ponto, histórico de autorização e alteração, bloqueio durante execução ativa e rejeição de teto abaixo de cobranças conciliadas mais reservas. Não chama modelos nem libera reservas. Dois testes específicos, tipos e lint aprovados; teto real US$ 24,20 inalterado.

Melhoria de identificação na avaliação, relacionada a INC-3-022: Em 27/11, preview passou a identificar candidatos no selo antes Beta V1 e no título da aba: A/3124 e B/3123. Plugin Vite gerado fora das worktrees; aplicação e revisões julgadas preservadas. Configurações carregadas pelo Vite e transformações conferidas para A/B. Exige reiniciar preview; não requer resume nem chamadas pagas.

Orientação de orçamento relacionada a INC-3-013: Em 27/11, instruções da avaliação corrigidas: conferir primeiro revise --check, interpretar adicional necessário zero/positivo, só então autorizar budget add/set. Retirada referência financeira fixa de 24/11. Aceite sem revisão explicitamente não chama modelos nem exige novo orçamento. Perguntas e respostas preservadas; ajuste aplicado ao gerador e ao avaliacao-dashboard.md.

Detalhamento e comando financeiro relacionados a INC-3-013: Em 27/11, revise --check passou a imprimir o comando budget add com o adicional exato quando positivo, sem alterar teto ou iniciar modelos. Reserva de nova revisão B: US$ 0,25 implementação + US$ 0,10 auxiliares; US$ 0,40 + US$ 0,10 por julgador, total US$ 1,35 menos saldo disponível. Teste confere cálculo, comando e ausência de sugestão quando há saldo; três testes da revisão, tipos e lint aprovados.

Política de tempo relacionada a INC-3-009: Em 27/11, política v1 de tempo extensível implementada para novos turnos primários: prazo da rota + até 15min em blocos de 5min, com atividade e progresso heurístico recentes, sem aumento de custo. timing.json registra fases, requisições Pi, ferramentas/overlap, p50/p95 e decisão; gates ganham duração. Manifestos novos incluem versão. 91 testes, tipos, lint e build aprovados sem chamadas pagas. Decisões e limites em harness-unified/docs/experimentos-proxima-etapa.md.

Preparação relacionada a INC-3-002: checagem local de tamanho e regra de família dos julgadores implementadas, sem redividir a etapa 3. Ver [teses e decisões](../../harness-unified/docs/experimentos-proxima-etapa.md). Abertos/resolvidos mantidos; nenhum novo incidente principal.


### INC-3-030 — Qualidade visual dos mini gráficos

Ajuste manual após aceite de B: padding interno de 10 unidades, SVG com proporção preservada, altura maior e traço mais fino; ponto único centralizado; barras com área de valores separada e alturas proporcionais sem mínimo artificial. Capturas do componente real com fixtures sintéticas em 390/430px; círculos inteiros e circulares confirmados por DOM. Não modifica motor ou worktrees históricas. 22 testes relacionados, tipos e lint aprovados. Evidências em [capturas](screenshots/chart-fix/todos-430.jpg). Nenhuma inferência paga ou reavaliação dos modelos.

Revisão de fechamento de INC-3-020 em 27/11: resolvido na revisão integrada do dashboard B por teste unitário com rerender da mesma instância e E2E com exclusão de dados sem reload antes da asserção. Evidências em DashboardPage.test.tsx:313, insights.spec.ts:124 e gates de B. O achado histórico não foi apagado.

Relatório de fechamento: [etapa 3 — Insights](../../harness-unified/checkpoints/etapa-3/RELATORIO.md), com o inventário completo e ajustes priorizados. Revisão documental em 27/11: 30 principais, 25 resolvidos, cinco abertos; oito notas de validação resolvidas.
