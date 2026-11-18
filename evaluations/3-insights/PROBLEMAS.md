# Problemas da etapa 3

Atualizado em 2026-11-18.

**7 problemas principais, 6 resolvidos e 1 aberto.** Há também 4 notas de validação local.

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
| INC-3-007 | Primeira chamada Qwen encerrou sem resposta textual utilizável | Aberto |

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

Investigar resposta, uso de ferramentas e contexto da chamada antes de atribuir a falha à qualidade do modelo ou do harness.

Evidências — `events.jsonl#sequence=6`, `events.jsonl#sequence=8`, `events.jsonl#sequence=11`, `events.jsonl#sequence=12`.

Reserva da implementação de 1500000 e da reflexão de 50000 microdólares. Valor faturado ainda não conciliado. Esta reserva representa exposição incerta.

## Notas de validação local

### VAL-3-001 — Erros de tipos e lint encontrados durante implementação

Inferência restrita de operationId por randomUUID, API Zod deprecated, Promises dos testes, rejeição sem Error, variável alterada em callback e invariância de ToolDefinition do SDK. Corrigidos antes dos commits finais dos respectivos blocos.

### VAL-3-002 — Runner tsx bloqueado por IPC no sandbox

tsx --test tentou criar socket/pipe indisponível no sandbox. Alterado para node --import tsx.

### VAL-3-003 — Instalação de dependências sem rede no sandbox

ENOTFOUND registry.yarnpkg.com na conferência local. A instalação foi repetida com acesso à rede e concluiu.

### VAL-3-004 — Tentativa de fixar Yarn prerelease pelo Corepack

A verificação em pacote temporário tentou baixar yarn@1.23.0-20220130.1630 e falhou. A conferência seguinte usou o Yarn real do projeto e concluiu.

## Fechamento da etapa

- Conferir e atualizar todos os IDs, mantendo os resolvidos.
- Somar problemas distintos, reincidências observadas, intervenções humanas e notas de validação.
- Relacionar as falhas às chamadas e candidatos com evidência disponível.
- Conciliar custos e explicitar reservas ainda incertas.
- Incluir este registro na retrospectiva e na avaliação final das duas trilhas.
