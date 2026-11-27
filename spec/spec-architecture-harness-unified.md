---
title: Plano de implementação do harness-unified
version: 1.0
date_created: 2026-11-18
last_updated: 2026-11-18
owner: Tiago Gouvea
tags: [architecture, harness, benchmark, json, pulsar]
status: em_implementacao
---

# Plano de implementação do harness-unified

Este documento define o harness unificado, a migração da base existente e o experimento da etapa `3-insights`. Reúne as decisões discutidas com Tiago, as observações das etapas 0–2 e as melhorias recentes do Claude. A seção 10 contém a lista de tarefas até a entrega completa.

## 1. Objetivo e escopo

Criar `harness-unified/` a partir das peças aproveitáveis dos harnesses existentes. Ele deve executar tarefas de desenvolvimento, comparar modelos sob condições registradas, apresentar evidências para avaliação humana e retomar após interrupções com orçamento e trabalho preservados.

O plano cobre quatro entregas coordenadas.

| Entrega | Local | Resultado esperado |
|---|---|---|
| Harness multimodelo | `harness-unified/` | Orquestração, configuração e persistência em JSON/JSONL, duelos, custos, terminal, painel, feedback e reflexões. |
| Aplicação da trilha unificada | `pulsar-unified/` | Continuação da aplicação Codex aprovada na etapa 2. |
| Aplicação da factory | `pulsar-factory/` | Mesma base da aplicação Codex, desenvolvida pela referência de skills e agentes adaptada ao fluxo local. |
| Avaliação externa | `evaluations/3-insights/` | Cenários comuns, avaliações cegas, respostas humanas e comparação dos dois produtos. |

A herança da aplicação será de `pulsar-codex/`. A avaliação entre as duas novas trilhas começa com o mesmo conteúdo de aplicação, especificações, design e dados de teste. A migração registra as aprovações anteriores como herdadas, com referência às evidências originais.

Tiago cria e seleciona o branch de cada etapa. A preparação do harness ocorre no branch escolhido para a próxima etapa e recebe um commit antes do desenvolvimento do produto. Correções posteriores no harness recebem versão e commit próprios, registrados nas tarefas afetadas.

O primeiro marco de entrega comprova o funcionamento do harness com simulações e probes limitados. A conclusão integral deste plano inclui uma execução real da etapa 3 nas duas trilhas, uma comparação humana e a retrospectiva salva.

## 2. Definições

| Termo | Significado |
|---|---|
| Etapa | Marco de produto que termina com verificação integrada e decisão humana. |
| Tarefa | Entrega coesa de um fluxo ou componente, associada a requisitos e critérios observáveis. |
| Papel | Função exercida por um modelo, como implementação, revisão ou julgamento. |
| Rota de modelo | Combinação de modelo, provedor, adapter, versão e parâmetros efetivos. |
| Candidato | Resultado independente produzido por um modelo para uma tarefa ou papel em comparação. |
| Tentativa | Ciclo produtivo de um candidato até uma resposta final, falha ou interrupção. |
| Turno | Uma interação delimitada com o agente que termina em entrega, revisão, diagnóstico ou correção. Chamadas internas de ferramentas pertencem a esse turno. |
| Chamada | Requisição contabilizável ao provedor. Um turno pode conter várias chamadas. |
| Gate | Verificação determinística executada pelo harness, com comando, revisão e evidência registrados. |
| Comparação | Avaliação de dois ou mais resultados para o mesmo trabalho e protocolo. |
| Duelo | Comparação de duas implementações independentes do mesmo recurso. |
| Worktree | Checkout Git separado para executar um candidato ou tarefa. |
| Reflexão | Relato final do próprio modelo sobre informações faltantes, aprendizados e erros observáveis. |
| Retrospectiva | Análise da etapa feita por outro agente com base em métricas, reflexões e evidências. |
| Projeção | Arquivo de consulta reconstruído a partir do histórico persistente de eventos. |
| Custo incerto | Exposição financeira de uma chamada cujo consumo final ainda precisa de conciliação. |

## 3. Requisitos, restrições e decisões

### 3.1 Requisitos do novo harness

| ID | Requisito |
|---|---|
| REQ-001 | Criar as novas pastas e herdar a aplicação Codex com manifesto da origem. |
| REQ-002 | Manter o branch de etapa sob controle de Tiago, usando worktrees temporárias em `HEAD` destacado. |
| REQ-003 | Usar JSON e JSONL para configuração, estado, custos, avaliações e interação programática. |
| REQ-004 | Recuperar execução, reservas financeiras, verificações e trabalho parcial após crash ou timeout. |
| REQ-005 | Permitir um ou mais modelos por papel, com configuração geral e sobrescrita por etapa ou tarefa. |
| REQ-006 | Suportar Pi e Codex CLI por uma interface de execução comum, além de executor simulado para validação. |
| REQ-007 | Executar resultados concorrentes do mesmo papel e submetê-los a julgamento independente. |
| REQ-008 | Submeter implementações concorrentes a dois julgadores independentes, com justificativas por candidato. |
| REQ-009 | Verificar código, testes, privacidade e interface conforme o escopo, preservando os critérios de aceite. |
| REQ-010 | Oferecer diagnóstico, reparo controlado de teste, desbloqueio e aceite humano pelo CLI. |
| REQ-011 | Reservar e conciliar custos por chamada, candidato, papel, tarefa, etapa e projeto. |
| REQ-012 | Produzir benchmark detalhado por rota e papel, com denominadores e evidências consultáveis. |
| REQ-013 | Exibir terminal colorido, separação entre tarefas, acompanhamento ao vivo e painel local. |
| REQ-014 | Disponibilizar feedback da etapa na raiz do harness e manter correções na mesma etapa. |
| REQ-015 | Preservar alternativas executáveis para comparação humana com quatro ou cinco perguntas salvas. |
| REQ-016 | Coletar reflexões ao fim dos turnos no contexto da sessão e armazená-las para observação. |
| REQ-017 | Gerar retrospectiva independente ao fechar a etapa e salvar propostas de melhoria. |
| REQ-018 | Preparar a factory de referência como trilha independente, com adaptações documentadas. |
| REQ-019 | Comparar externamente os dois produtos em código, funcionalidade, uso humano e esforço. |
| REQ-020 | Entregar documentação operacional, testes de recuperação e evidências de uma execução real completa. |

JSONL contém um objeto JSON por linha. Markdown continua sendo usado nas especificações humanas, prompts, relatórios e formulários. Screenshots e traces conservam seus formatos próprios. O runtime do novo harness tem JSON/JSONL como fonte de estado e consulta.

O planejamento inicial usa poucas tarefas coesas, conforme a estratégia que funcionou no Codex. Para um projeto novo, o planejador pode ler Markdown comum e propor um plano JSON rastreável. O mapa de requisitos existente do Pulsar pode ser importado diretamente. O contrato final do plano preserva origem, dependências e critérios.

### 3.2 Peças a aproveitar

| Origem | Peça | Aplicação no novo harness |
|---|---|---|
| Codex | Plano por requisitos e tarefas coesas | Base do planejamento e da rastreabilidade. |
| Codex | Executor Pi, artefatos por tentativa e reparo de resposta | Base da execução com classificação de falhas. |
| Codex | Reserva em microdólares, conciliação e chamadas incertas | Reimplementar sobre eventos JSONL e projeções JSON. |
| Codex | Aprovação vinculada à revisão | Validar o conteúdo exato aceito pelo humano. |
| Codex | Painel local, relatórios e terminal | Reaproveitar consultas e apresentação sobre o novo armazenamento. |
| Codex | Verificação visual ligada ao fechamento | Ampliar para estados e rotas de cada candidato. |
| Claude | Worktrees e adapter Codex CLI | Isolamento, execução de candidatos e variedade de rotas. |
| Claude | Gates de privacidade, layout, acessibilidade e testes | Adaptar ao perfil mobile do Pulsar. |
| Claude | Pacote de checkpoint, dúvidas e riscos | Integrar com feedback único na raiz e dados estruturados. |
| Claude | Conciliação de custo pelo provedor | Complementar uso reportado e estimativas com evidência financeira. |
| Claude | Torneio de implementações | Reaproveitar isolamento e artefatos, ampliando julgamento e métricas. |

### 3.3 Incorporação das melhorias recentes do Claude

A leitura de `harness-claude/observacoes/melhorias-pos-etapa-2.md` foi confrontada com o código do commit `b778d39524fb4ae08093e13d3f41ba3c24ffb590`, de 2026-11-18. O documento informa 51 testes aprovados no harness Claude. Essa é evidência reportada pela trilha original. A execução das verificações do novo harness faz parte da seção 10.

| Melhoria recente | Decisão para o unified | Critério de adaptação |
|---|---|---|
| 1. `unblock` | Incorporar. | Reabrir explicitamente a tarefa, mantendo histórico de tentativas e custo acumulado. Uma concessão de tentativas adicionais gera evento próprio. Ampliação de teto financeiro exige valor autorizado. |
| 2. `accept` | Incorporar. | Permitir exceção humana à revisão com gates obrigatórios válidos para o conteúdo atual. Guardar motivo, achados aceitos e revisão. Mudança posterior exige revalidação. |
| 3. Reparo de teste defeituoso | Incorporar como papel `testRepair`, acionado sob demanda. | Limitar inicialmente a uma intervenção por tarefa, com causa e evidência. Conferir intenção, casos e resultados esperados, além da quantidade de asserts. |
| 4. Feedback único na raiz | Incorporar. | Usar `feedback-etapa-3.md`, arquivar cada rodada e vincular o formulário à revisão apresentada. |
| 5. Lint e formato antes de proteger testes | Incorporar. | Validar os testes comuns ao preparar o experimento. Falhas esperadas por ausência de implementação são classificadas. |
| 6. Parada na segunda falha idêntica | Ampliar para qualquer tarefa. | Detectar a mesma assinatura com o mesmo modelo ou modelos diferentes. Encaminhar diagnóstico antes de nova implementação. |
| 7. Regressão visual nas features de UI | Incorporar com escopo. | Executar os testes visuais afetados no fim da tarefa de UI e a suíte integrada no fim da etapa. Registrar quantidade de casos realmente executados. |
| 8. Revisão bloqueada por `major` e `blocker` | Incorporar. | Guardar itens `minor` como pendências. Rejeição sem motivo ou evidência suficiente gera revisão incompleta. Critérios obrigatórios continuam verificáveis. |
| 9. Capturas com usuário de teste | Incorporar com fixtures explícitas. | Preparar autenticação, dados e estado da rota. Conferir que o setup funcionou antes de capturar a tela. |
| 10. Diff por `merge-base` | Incorporar. | Comparar o candidato com sua base comum, registrando base, ponta e arquivos. Após integrar uma base nova, repetir as verificações afetadas. |
| 11. Fechamento acessível com teto atingido | Incorporar com orçamento previsto. | Aprovação e leitura de feedback usam parser local. Reflexões, formatação e retrospectiva usam reservas explícitas e respeitam o teto global. |
| 12. Alertas com números | Incorporar. | Mostrar gasto, reservas, exposição incerta, teto e custo previsto da próxima operação. |
| 13. Firebase CLI no `doctor` | Incorporar. | Verificar binário, autenticação e ambiente dos subprocessos. Informar se a execução suporta preview local e publicação configurada. |
| Instalação antes do primeiro worker | Incorporar. | Preparar cada worktree antes de chamar o modelo. Reinstalar conforme mudanças no lockfile. |
| Perfil mobile e navegador visível | Incorporar como configuração. | Usar as larguras de aceite do Pulsar e permitir modo visível para acompanhamento. Portas e emuladores devem ser isolados. |

O relatório novo corrige uma hipótese anterior do Observer. O falso diff que aparentava apagar a F-2.03 vinha da comparação com a ponta da branch enquanto ela avançava. A alteração por `merge-base` trata esse caso. A criação no `HEAD` e a atualização da base antes da integração continuam sendo passos verificáveis.

No código atual do Claude, `unblock` reduz o contador usado pelo limite e cria um novo recorte financeiro por `spendSince`. O unified usa concessões explícitas e mantém os totais originais. O reparo atual usa contagem de asserts como parte da proteção. No unified, a revisão também verifica o significado das asserções e a cobertura do critério.

### 3.4 Papéis

| Papel configurável | Saída | Condição de execução |
|---|---|---|
| `planner` | Plano com requisitos, tarefas, dependências e dúvidas. | Planejamento inicial ou revisão estrutural solicitada. |
| `testAuthor` | Casos comuns, fixtures e critérios executáveis. | Preparação de comparação ou tarefa crítica. |
| `implementer` | Código, testes e resumo de entrega. | Implementação e correção, com perfil de dificuldade configurável. |
| `functionalReviewer` | Achados funcionais e de qualidade do código. | Resultado elegível para revisão. |
| `visualReviewer` | Avaliação das telas e estados afetados. | Tarefa com interface. |
| `securityReviewer` | Achados de autorização, privacidade e acesso a dados. | Escopo de segurança identificado no plano. |
| `judge` | Avaliação comparativa por candidato, preferência e justificativa. | Mais de um resultado do mesmo papel. |
| `diagnostic` | Causa provável, evidência e próxima ação. | Falha ambígua ou repetida. |
| `testRepair` | Diagnóstico e proposta de reparo dos testes. | Falha repetida atribuível ao teste, com critérios de execução preservados. |
| `responseFormatter` | Resposta recuperada conforme o schema. | Há texto útil e a validação local do formato falhou. |
| `stageAnalyst` | Retrospectiva e propostas ligadas a evidências. | Fechamento da etapa, com métricas e feedback humano disponíveis. |

A reflexão é um turno final do próprio participante, identificado como `purpose: reflection`. Usa o mesmo modelo e o contexto de trabalho disponível. O orquestrador executa os comandos, gates, reservas, integração Git e transições de estado.

### 3.5 Política de modelos e comparação

- Cada papel aceita aliases configuráveis. A etapa e a tarefa podem sobrescrever a configuração geral.
- Um modelo produz um resultado. Vários modelos configurados para comparação produzem resultados independentes do mesmo trabalho.
- Fallbacks são declarados em uma lista própria e entram após falha técnica de uma rota, respeitando o orçamento.
- Comparações de planos, testes, revisões e diagnósticos recebem um julgador externo aos participantes.
- Comparações de implementações recebem dois julgadores de modelos diferentes, externos aos autores. Famílias diferentes são preferidas quando houver rotas elegíveis disponíveis.
- Os julgadores recebem o mesmo pacote de evidências, em sessões independentes, com identidade dos candidatos ocultada e ordem registrada.
- O conjunto de julgadores tem tamanho finito. Concordância gera preferência provisória. Divergência segue para checagem objetiva e, se persistir, decisão humana.
- O plano registra a possibilidade de empate, ambos inadequados e evidência insuficiente.
- Se faltar julgador elegível, a comparação aguarda configuração ou decisão humana. O primeiro candidato da lista conserva sua identidade e seu estado.
- O benchmark conserva o resultado técnico de cada candidato elegível, inclusive quando outro candidato é escolhido.
- O experimento inicial usa uma matriz congelada, com variedade escolhida previamente e contagem de amostras por papel. O histórico das reflexões fica disponível para análise humana.

Com três ou mais candidatos, cada julgador avalia todos e registra sua ordenação com justificativas. A avaliação humana apresenta pares A/B definidos previamente no protocolo, preservando o vínculo com a comparação principal. A quantidade de pares e a regra de consolidação ficam registradas antes da execução para controlar esforço e custo.

### 3.6 Controle de branches e isolamento

Tiago cria e seleciona os branches de etapa. O harness fixa a referência ao iniciar a etapa e confere sua consistência nas retomadas e integrações. Worktrees de candidatos usam `HEAD` destacado. A integração é serializada e restrita aos arquivos da aplicação alvo.

Como o monorepo é compartilhado, mudanças em outra trilha precisam ser distinguidas de mudanças nos arquivos do candidato. O controle de revisão usa a árvore da aplicação e o conteúdo efetivo dos arquivos relevantes, incluindo arquivos novos. O índice Git e alterações de outras pessoas são preservados.

As duas trilhas experimentais usam portas, emuladores, dados e diretórios de execução próprios. A concorrência de modelos e a concorrência dos gates são configuráveis separadamente. O benchmark registra a execução simultânea e a espera por recursos locais.

## 4. Interfaces e contratos de dados

### 4.1 Estrutura prevista

```text
Pulsar/
  harness-unified/
    AGENTS.md
    README.md
    harness.config.json
    feedback-etapa-3.md
    src/
      config/
      state/
      execution/
      orchestration/
      verification/
      comparisons/
      accounting/
      reports/
      cli/
      dashboard/
    prompts/
    tests/
    .harness/
      active.json
      runs/<runId>/
        plan.json
        events.jsonl
        state.json
        calls.jsonl
        attempts/<attemptId>/
        comparisons/<comparisonId>/
        feedback/
        reflections.jsonl
        retrospective.json
  pulsar-unified/
  pulsar-factory/
    .claude/skills/factory/
    .claude/agents/
    factory/
  evaluations/3-insights/
    protocol.json
    scenarios.json
    comparisons/<comparisonId>/
    product-comparison.json
    RELATORIO.md
```

Os diretórios em `src/` indicam responsabilidades. A implementação pode agrupar módulos pequenos. A divisão deve acompanhar o código reaproveitado e os pontos efetivos de manutenção.

### 4.2 Persistência

| Arquivo | Responsabilidade | Escrita |
|---|---|---|
| `active.json` | Apontar a execução ativa para os comandos curtos. | Atômica, sob controle do processo responsável. |
| `plan.json` | Plano versionado, referências de origem e critérios. | Nova versão explícita quando o plano muda. |
| `events.jsonl` | Histórico persistente das transições, reservas, chamadas, gates, aprovações e integrações. | Append pelo único processo gravador. |
| `state.json` | Estado atual, última sequência aplicada e andamento das tarefas. | Projeção reconstruível, com troca atômica do arquivo. |
| `calls.jsonl` | Uma linha por chamada e sua situação financeira consolidada. | Projeção reconstruída dos eventos, substituída atomicamente ao consolidar. |
| Artefatos por tentativa | Prompts redigidos, resposta, diff, resultado, gates, screenshots e trace. | Arquivos identificados por tentativa e revisão. |
| `reflections.jsonl` | Projeção dos relatos experimentais coletados. | Escrita derivada dos eventos e artefatos da reflexão. |
| `retrospective.json` | Resultado e referências da análise final. | Salvo com versão e hash do conjunto analisado. |

Eventos recebem `eventId`, `sequence`, `schemaVersion`, `at`, `runId`, `type`, referências de entidade e `payload`. IDs de operação tornam reservas, conciliações, importações, feedback e integrações idempotentes.

O processo persiste a intenção e a reserva antes de uma ação externa. Um checkpoint registra a sequência aplicada. Na retomada, eventos posteriores ao checkpoint são reaplicados. Escritas críticas usam sincronização de arquivo e substituição atômica. Uma linha final incompleta é recuperada com registro da ocorrência. Corrupção no meio do histórico produz diagnóstico e preserva o arquivo para inspeção.

O bloqueio do gravador inclui PID, identificador da execução e heartbeat. Workers devolvem resultados ao controlador. CLI e painel encaminham comandos ao controlador ativo. Com ele parado, uma operação administrativa adquire a mesma trava. O painel lê projeções e identifica quando elas precisam de atualização.

Valores financeiros são persistidos como strings de microdólares inteiros. O cálculo usa inteiros e mantém a origem da cotação. A leitura de `calls.jsonl` permite consultas com `jq`, por papel, tarefa, etapa, provedor, rota ou tipo de falha.

Uma sessão de implementação pode fazer várias requisições ao provedor enquanto usa ferramentas. A telemetria conserva cada requisição observável sob seu `callId`, vinculada ao mesmo `turnId`, e também o total do turno. O orçamento acompanha o consumo incremental e os limites de tokens e chamadas. Quando um adapter só expõe o total da sessão, o registro informa essa granularidade e a cobertura de medição disponível.

### 4.3 Configuração ilustrativa de uma comparação

Os aliases abaixo são exemplos de estrutura. A matriz real será preenchida com rotas que passarem pelo probe no ambiente da execução.

```json
{
  "schemaVersion": 1,
  "project": {
    "id": "pulsar-unified",
    "workspace": "../pulsar-unified",
    "timezone": "America/Sao_Paulo"
  },
  "roles": {
    "implementer": {
      "mode": "compare",
      "models": ["coder-a", "coder-b"],
      "fallbackModels": ["coder-reserve"],
      "judges": ["judge-a", "judge-b"],
      "humanEvaluation": true
    },
    "functionalReviewer": {
      "mode": "compare",
      "models": ["reviewer-a", "reviewer-b"],
      "judges": ["review-judge"]
    },
    "stageAnalyst": {
      "mode": "single",
      "models": ["analyst-a"]
    }
  },
  "reflection": {
    "enabled": true,
    "collectAfterEachTurn": true,
    "usagePolicy": "observation_only"
  },
  "execution": {
    "candidateConcurrency": 2,
    "gateConcurrency": 1
  }
}
```

O schema valida capabilities de ferramentas, visão e reflexão. A configuração inclui tetos financeiros, tokens, duração, quantidade de tentativas, quantidade de reparos, portas, gates e política de seleção. Os totais do orçamento devem incluir implementadores, revisores, julgadores, probes, formatação, reflexões e retrospectiva.

### 4.4 Interface de execução e sessão

Cada adapter precisa iniciar um candidato, executar um turno, salvar a resposta e o uso, cancelar, informar o estado da sessão e finalizar recursos. O contrato expõe suporte a continuação, ramificação, ferramentas, visão e detalhes de custo.

O Pi atual já permite um novo `session.prompt()` antes de `session.dispose()`. O SDK instalado oferece seleção de ferramentas ativas e navegação da sessão por ramificações. O adapter Codex CLI atual usa `--ephemeral`. O suporte a continuação e reflexão dessa rota precisa ser implementado e validado na CLI disponível.

A coleta de reflexão começa depois que o resultado principal e o diff foram congelados. O turno usa ferramentas desativadas ou uma restrição equivalente efetiva. A reflexão usa uma ramificação do checkpoint final quando o adapter permite isso. A continuação produtiva parte do checkpoint anterior à reflexão. Quando a rota só permitir coleta seguida de encerramento, a tentativa seguinte recebe os artefatos produtivos salvos em uma nova sessão.

O registro informa `contextMode`, `sessionId`, `parentCheckpointId`, presença de compactação e motivo de indisponibilidade. Os modos previstos são `same_session`, `forked_session`, `resumed_session`, `reconstructed` e `unavailable`. Uma reconstrução recebe essa identificação explícita. Falha de reflexão conserva o resultado da tarefa e fica registrada para o experimento.

### 4.5 Benchmark por chamada e candidato

| Grupo | Campos ou medidas essenciais |
|---|---|
| Identidade | `runId`, `stageId`, `taskId`, `candidateId`, `attemptId`, `turnId`, `callId`, papel e propósito. |
| Rota | Alias, modelo solicitado e resolvido, provedor, adapter, versão, família, parâmetros e capabilities. |
| Condições | Base Git, fingerprint do workspace, hashes do prompt, plano, testes, dados, rubrica e configuração. |
| Tempo | Início, primeira resposta, primeira ferramenta, fim, duração ativa, espera e tempo total. Campos indisponíveis recebem estado próprio. |
| Consumo | Entrada sem cache, saída, leitura e escrita de cache quando reportadas, fonte e semântica das contagens. |
| Dinheiro | Reservado, confirmado, estimado, incerto, equivalente de API, modalidade de cobrança e evidência de conciliação. |
| Execução | Resposta útil, schema válido, reparos de formato, ferramentas, timeout, transporte, catálogo, quota e trabalho recuperado. |
| Qualidade | Critérios comprovados, gates, defeitos, achados por severidade, decisão dos julgadores e avaliação humana. |
| Atribuição | Arquivos observados antes e depois, arquivos declarados, autor inicial, corretores e parcela reaproveitada. |
| Artefatos | Caminhos, hashes e referências de resposta, diff, logs, screenshots, traces e relatórios. |

Relatórios agregam por rota, papel, tarefa e etapa. Mostram tamanho da amostra, taxa de sucesso técnico, taxa de elegibilidade, aprovação inicial e após correções, custo até aceite, tempo até aceite, intervenções humanas e preferência nos duelos. Mediana e percentis incluem o número de observações. Métricas sem evidência ficam como desconhecidas.

Para revisores, registrar concordância, achados confirmados, falsos positivos verificados e defeitos confirmados posteriormente pelo humano. Uma aprovação ou rejeição isolada conserva seu veredito e a validação posterior. O benchmark também inclui os custos das alternativas e do julgamento no total da entrega.

### 4.6 Avaliação humana e seleção

Cada comparação guarda `comparisonId`, revisões, cenários, URLs, mapa cego dos candidatos, ordem de apresentação, perguntas e respostas. Os formulários usam as opções `A`, `B`, `empate`, `nenhuma` e `nao_avaliado`, com comentário livre e espaço para registrar defeitos.

As cinco perguntas padrão são salvas antes da sessão humana e adaptadas ao recurso.

1. Em qual versão foi mais fácil concluir o fluxo proposto?
2. Qual versão apresentou o resultado mais correto e completo para o cenário?
3. Qual explicou melhor os números, estados e mensagens?
4. Qual funcionou melhor com poucos dados, ausência de dados e erro?
5. Qual você escolheria para continuar usando e o que precisaria corrigir nela?

Para comparar o motor estatístico, o roteiro apresenta o mesmo conjunto de entradas, saídas esperadas e uma forma de inspecionar o resultado. A comparação visual usa estados e rotas equivalentes. As respostas são persistidas em JSON e vinculadas ao hash das perguntas. A identidade dos modelos e os votos automáticos ficam disponíveis após a resposta humana.

O julgamento automático produz preferência provisória. Quando a configuração exigir avaliação humana, a escolha definitiva aguarda essa resposta. A escolha humana fica registrada junto aos gates e aos achados. Candidatos com falha obrigatória permanecem identificados como inelegíveis até correção e revalidação.

### 4.7 Reflexão e retrospectiva

Cada reflexão responde às quatro perguntas abaixo com referências a arquivos, testes, mensagens ou eventos observáveis.

1. Que informação faltou no início e em que decisão isso fez diferença?
2. O que foi aprendido durante o trabalho que teria mudado a abordagem?
3. Onde houve erro ou retrabalho e qual evidência demonstra isso?
4. O que poderia melhorar numa próxima interação equivalente?

Revisores e julgadores também informam qual evidência faltou para sustentar o veredito. O relato pode registrar ausência de observação. O harness salva a resposta original, o objeto validado, o modelo, o contexto e o custo da coleta.

A política `observation_only` restringe o consumo dessas respostas à visualização humana e ao `stageAnalyst` de fechamento. O construtor de contexto produtivo, o roteador, os prompts ativos e os arquivos de instruções usam suas fontes configuradas. Um teste específico verifica que reflexões e propostas experimentais ficam fora dessas entradas.

O `stageAnalyst` recebe métricas consolidadas, reflexões de todos os participantes, falhas, votos, respostas humanas e diferenças entre a primeira entrega e a versão aceita. Cada proposta contém observação, evidências, hipótese de causa, mudança sugerida, impacto esperado e experimento de validação. O analista produz um artefato para revisão humana. Sua execução e seu custo também entram no fechamento financeiro da etapa.

### 4.8 CLI e terminal

Os comandos abaixo assumem a configuração local e a execução ativa. Opções explícitas continuam disponíveis para consultar execuções antigas.

| Comando previsto | Uso |
|---|---|
| `yarn harness doctor` | Ambiente, dependências, portas, emuladores e capacidades dos adapters. |
| `yarn harness models` | Rotas cadastradas, elegibilidade e último probe. |
| `yarn harness models probe <alias>` | Probe limitado pelo runtime real e contrato do papel. |
| `yarn harness plan` | Gerar ou apresentar o plano JSON rastreável. |
| `yarn harness run` | Executar a etapa configurada. |
| `yarn harness resume` | Retomar a execução consistente. |
| `yarn harness status` | Estado, tarefas, custos, bloqueios e próxima ação. |
| `yarn harness watch` | Acompanhar eventos e chamadas no terminal. |
| `yarn harness pause` | Solicitar pausa com checkpoint dos trabalhos em andamento. |
| `yarn harness stop` | Encerrar a execução preservando o histórico e os artefatos. |
| `yarn harness unblock <taskId\|all>` | Reabrir tarefa e registrar concessões necessárias. |
| `yarn harness retry <taskId>` | Retomar o diagnóstico ou a próxima tentativa autorizada. |
| `yarn harness accept <taskId> --reason "motivo"` | Registrar aceite humano de revisão com gates válidos. Em duelo, exige candidato explícito. |
| `yarn harness approve` | Ler feedback, registrar aceite ou criar correções na mesma etapa. |
| `yarn harness compare <comparisonId>` | Abrir evidências, roteiro e alternativas para avaliação. |
| `yarn harness benchmark` | Consolidar métricas da execução ou etapa. |
| `yarn harness costs` | Consultar custo, reservas e conciliação. |
| `yarn harness reconcile <callId>` | Conciliar cobrança com evidência do provedor. |
| `yarn harness dashboard` | Abrir o painel local de acompanhamento e avaliação. |

O terminal usa azul para tarefa e fase, ciano para modelo e chamada, verde para conclusão, amarelo para retry e decisão pendente, vermelho para erro e cinza para horários e caminhos. Sempre há uma linha vazia entre tarefas. Logs paralelos identificam tarefa, candidato, modelo e papel. Cores respeitam TTY e `NO_COLOR`. Arquivos de log ficam em texto simples e JSONL.

Uma linha de conclusão de chamada informa horário em São Paulo, tarefa, candidato, papel, modelo, resultado, duração, custo e progresso. Timestamps persistidos usam UTC. O resumo final de cada parada mostra causa, artefatos, saldo e comando seguinte. O painel apresenta os mesmos totais obtidos pelo CLI.

### 4.9 Fluxo de desenvolvimento completo

1. Resolver a execução ativa, ler a configuração e conferir o branch selecionado.
2. Validar o ambiente e a disponibilidade das rotas necessárias.
3. Ler o plano aprovado ou gerar uma proposta rastreável a partir das especificações.
4. Congelar protocolo, rubrica, parâmetros e limites da comparação.
5. Preparar fixtures e testes comuns quando a tarefa exigir comparação ou aceite crítico.
6. Criar worktrees de todos os candidatos no mesmo commit e instalar dependências.
7. Reservar o custo das operações previstas antes de iniciar chamadas pagas.
8. Executar os candidatos e persistir eventos, uso, checkpoints e arquivos observados.
9. Congelar cada resultado e executar os gates definidos para a tarefa.
10. Encaminhar falhas a diagnóstico e correção conforme categoria, limite e orçamento.
11. Coletar a reflexão do turno no contexto disponível e guardar seu artefato.
12. Executar revisões de código, interface e segurança conforme o escopo.
13. Comparar resultados com julgadores independentes e salvar cada voto e sua evidência.
14. Apresentar alternativas executáveis e perguntas quando houver avaliação humana.
15. Registrar a decisão, atualizar a base do escolhido e revalidar a integração necessária.
16. Integrar o candidato escolhido, salvar os artefatos das alternativas e concluir a tarefa.
17. Prosseguir com tarefas independentes. Dependências bloqueadas ficam visíveis no progresso.
18. Ao terminar a etapa, executar a suíte integrada, preparar preview e emitir checkpoint.
19. Ler `feedback-etapa-3.md` e criar `human-corrections` quando houver ajustes.
20. Repetir o ciclo de correção e revisão da mesma etapa até a decisão humana.
21. Congelar os resultados dos dois projetos e realizar a comparação externa comum.
22. Gerar a retrospectiva, conciliar custos e emitir o relatório final.
23. Encerrar no gate humano da etapa. A etapa seguinte começa após seleção do branch por Tiago e comando de retomada.

## 5. Critérios de aceite

| ID | Requisito | Evidência de aceite |
|---|---|---|
| AC-001 | REQ-001 | Os manifestos das duas aplicações apontam a mesma origem e os hashes iniciais dos arquivos de produto coincidem. |
| AC-002 | REQ-002 | Execução, retomada e integração conservam o branch escolhido. Troca externa é diagnosticada. Arquivos de outra trilha permanecem fora do commit da tarefa. |
| AC-003 | REQ-003 | Uma instalação nova executa o ciclo completo usando JSON/JSONL e consulta os dados com `jq`. O código ativo do unified está livre de dependência de SQLite. |
| AC-004 | REQ-004 | Interrupção após reserva, resposta ou integração retoma com efeito idempotente e mantém os custos e diffs correspondentes. |
| AC-005 | REQ-005 | Uma mudança de configuração seleciona um ou vários modelos por papel e as sobrescritas por tarefa são registradas. |
| AC-006 | REQ-006 | Pi, Codex CLI e executor simulado cumprem o contrato documentado e expõem suas capacidades verificadas. |
| AC-007 | REQ-007 | Dois resultados de análise ou revisão são preservados e avaliados por um julgador externo. |
| AC-008 | REQ-008 | Dois implementadores recebem a mesma base. Dois julgadores independentes avaliam ambos. Empate e ausência de candidato elegível têm encaminhamento registrado. |
| AC-009 | REQ-009 | Os gates cobrem o escopo da tarefa e os critérios obrigatórios da etapa. Mudança na revisão invalida a evidência afetada. |
| AC-010 | REQ-010 | `unblock`, `retry`, `accept` e reparo de teste funcionam pelo fluxo normal e geram eventos auditáveis. |
| AC-011 | REQ-011 | O total do relatório corresponde às chamadas e conciliações. Chamadas auxiliares, reflexões e exposição incerta entram no orçamento. |
| AC-012 | REQ-012 | O benchmark permite reconstruir uma decisão até chamada, prompt, gate, diff, voto e resposta humana. |
| AC-013 | REQ-013 | O terminal separa tarefas com linha vazia, usa cores em TTY e imprime a próxima ação. CLI e painel exibem os mesmos totais. |
| AC-014 | REQ-014 | O feedback na raiz cria correções delimitadas, arquiva a rodada e reapresenta a mesma etapa com nova revisão. |
| AC-015 | REQ-015 | O humano consegue testar A/B em condições equivalentes e salvar as respostas vinculadas às versões avaliadas. |
| AC-016 | REQ-016 | Turnos produtivos e de revisão geram reflexão ou motivo de indisponibilidade. A continuação produtiva usa o checkpoint anterior à reflexão. |
| AC-017 | REQ-017 | A retrospectiva referencia métricas e relatos existentes. Suas propostas são salvas e a configuração ativa mantém a versão registrada. |
| AC-018 | REQ-018 | A factory desenvolve uma tarefa no projeto alvo com integração compatível com o controle manual de branches e telemetria exportada. |
| AC-019 | REQ-019 | Os dois projetos são avaliados pelos mesmos cenários e perguntas, com relatórios da primeira entrega e do aceite final. |
| AC-020 | REQ-020 | A etapa 3 chega ao fechamento completo com documentação suficiente para Tiago iniciar, acompanhar, corrigir, comparar e aprovar. |

## 6. Estratégia de validação e testes

Reutilizar Vitest e Playwright presentes no projeto. Acrescentar testes quando protegerem contratos, recuperação financeira, comparação ou uma regressão identificada. Executar as conferências de implementação ao final de cada bloco coerente concluído, conforme as instruções locais.

| Nível | Casos prioritários |
|---|---|
| Unitário | Schemas, projeções, custos, semântica de cache, assinaturas de falha, elegibilidade, consolidação de votos e parser do feedback. |
| Integração | Ciclo com executor simulado, dois candidatos, dois julgadores, empate, falha parcial, recuperação, conciliação e feedback repetido. |
| Git | Monorepo, worktrees destacadas, branch alterado externamente, base avançando, arquivo novo, integração interrompida e alterações fora do escopo. |
| Dados | Importação do espelho Codex, repetição da importação, reconstrução de projeções, cauda JSONL incompleta e detecção de corrupção interna. |
| Sessão | Reflexão na sessão ou ramificação correta, ferramentas desativadas, custo incremental e continuidade a partir do checkpoint produtivo. |
| Navegador | Painel local, avaliação A/B, setup de fixture, mobile, acessibilidade e ciclo de feedback até aceite. |
| Provedor real | Probe por rota com ferramenta, contrato de resultado, uso, cobrança, cancelamento e recursos de sessão reportados. |
| Produto | Mesmos testes externos de aceite sobre `pulsar-unified/` e `pulsar-factory/`, com dados sintéticos e expectativas fechadas. |

Gates da aplicação rodam depois de um bloco produtivo do candidato. Durante um retry, executar primeiro o caso afetado quando houver evidência suficiente para delimitá-lo. No fechamento da etapa, executar a suíte integrada. Verificações podem ser reutilizadas quando revisão, entradas e versão do gate coincidem.

O protocolo de comparação registra tempo local sob concorrência, chamadas interrompidas, quantidade de tentativas permitidas e limites de recursos. Repetições adicionais recebem um novo identificador de ensaio para manter rastreável a primeira tentativa.

## 7. Fundamentação das decisões

As etapas anteriores mostram que o Codex entregou fluxos coesos com menos chamadas e custo menor. Também exigiu intervenções por resposta vazia, contrato incompatível e recuperação de sessões. A trilha Claude oferece peças de isolamento, gates e comunicação humana úteis, mas teve repetição de falhas de infraestrutura, testes defeituosos, revisões de escopo incorreto e perda de eficiência em tarefas muito fragmentadas.

O unified combina a granularidade de produto do Codex com os mecanismos operacionais que amadureceram no Claude. As melhorias de novembro já cobrem desbloqueio, aceite, feedback, reparo e revisão. A implementação nova reforça vínculo entre revisão e gates, preservação dos totais financeiros e comparabilidade dos testes após reparo.

O benchmark é parte da execução desde a primeira chamada. Uma taxa de JSON válido, um teste aprovado, uma implementação escolhida e uma preferência humana possuem evidências próprias. Os relatórios permitem consultar cada medida e relacioná-las ao resultado final.

A factory constitui uma comparação entre sistemas completos de desenvolvimento. Como ela usa uma combinação própria de modelos, os resultados dessa rodada incluem arquitetura e seleção de modelos. Um experimento posterior com o mesmo modelo e os mesmos limites pode investigar o efeito específico da orquestração.

## 8. Dependências e integrações

| Dependência | Capacidade necessária | Tratamento |
|---|---|---|
| Node.js e TypeScript | Executar o harness e validar seus contratos. | Aproveitar a base Codex e conferir versões instaladas no bloco de preparação. |
| Pi SDK | Sessões, ferramentas, múltiplos provedores e métricas. | Reutilizar a integração e validar o ciclo de sessão ampliado. |
| Codex CLI | Execução independente via CLI, eventos JSONL e contexto de sessão. | Adaptar e testar a CLI efetivamente instalada. |
| Claude Code | Executar a factory com skills e agentes. | Conferir capacidades e modelos disponíveis antes da trilha experimental. |
| Git | Base comum, worktrees, diffs e checkpoints. | Respeitar o branch selecionado e o escopo de cada aplicação. |
| Firebase e emuladores | Auth, regras, dados sintéticos e testes isolados. | Atribuir ambientes e portas distintos às duas trilhas e aos candidatos. |
| Playwright e Axe | Evidência de interface, navegação e acessibilidade. | Usar o perfil mobile e as rotas relevantes da aplicação. |
| APIs de provedores | Inferência, uso reportado e conciliação financeira. | Registrar credencial por nome, request ID e erros com segredos mascarados. |
| Factory de referência | Skill, agentes, scripts e estado de jobs. | Fixar commit da origem e documentar o conjunto de adaptações locais. |

A referência externa é `zazencodes/zazencodes-season-3`, diretório `src/software-factory-claude-code-v2`. A versão consultada usa issues, PRs, branches por job e merge pelo GitHub. Para este experimento, será criado um modo de execução local da fila da etapa, com checkout destacado por job e integração no branch selecionado. O escopo de cada job será restrito a `pulsar-factory/` no monorepo.

As adaptações da factory cobrem entrada local dos jobs, raiz da aplicação, transporte de integração Git, portas, comandos do Pulsar e exportação de telemetria. O fluxo de intake, especificação, construção, gates, revisão e aprovação é preservado e versionado. Seus documentos Markdown de trabalho podem continuar como artefatos originais. O estado e o intercâmbio com a avaliação externa usam JSON/JSONL.

O custo da factory é calculado originalmente a partir dos transcripts dos subagentes e de uma tabela de preços. A medição externa precisa incluir também o consumo do orquestrador, a modalidade de cobrança e a diferença entre equivalente de API e valor efetivamente faturado. A instalação e a versão adaptada são verificadas antes de iniciar a etapa do produto.

## 9. Exemplos e casos de borda

| Situação | Comportamento esperado |
|---|---|
| Dois candidatos passam e os julgadores concordam | Salvar ambos, registrar preferência provisória e abrir avaliação humana quando configurada. |
| Dois candidatos passam e os julgadores divergem | Conferir os pontos contestados com evidência objetiva e encaminhar a divergência persistente ao humano. |
| Só um candidato passa nos gates | Registrar elegibilidade e qualidade de cada um. O elegível pode seguir para aceite conforme a política de avaliação. |
| Todos falham | Diagnosticar, preservar trabalho e seguir o limite de correção. O estado final informa a ausência de candidato elegível. |
| Mesma falha de gate duas vezes | Suspender a repetição produtiva, classificar a causa e considerar reparo controlado do teste. |
| Teste comum é reparado durante um duelo | Versionar o teste e reavaliar todos os candidatos sob essa versão. Manter o ensaio anterior consultável. |
| Teste foi enfraquecido com a mesma quantidade de asserts | A revisão compara intenção e resultados esperados e registra a violação do critério. |
| Setup de screenshot falha | Marcar captura inválida, salvar diagnóstico e corrigir a preparação antes da revisão visual. |
| Regressão visual seleciona zero casos | Registrar a ausência de cobertura. Para um critério obrigatório, solicitar o teste ou evidência correspondente. |
| Modelo entrega código e falha no JSON final | Tentar validação e reparo local. Havendo texto útil, executar o formatador limitado e preservar o diff. |
| Modelo encerra com resposta vazia | Registrar falha de execução e estado financeiro, aplicar a política da rota e inspecionar o trabalho parcial. |
| Processo morre após chamar o provedor | Retomar a partir do evento de início, preservar reserva e conciliar pelo request ID quando disponível. |
| Julgador falha | Manter resultados e votos já recebidos. Retomar apenas as avaliações pendentes dentro do limite autorizado. |
| Humano aceita uma revisão reprovada | Conferir candidato e gates atuais, guardar motivo e registrar a exceção de revisão. |
| Branch ou base muda durante a tarefa | Preservar o candidato, identificar o escopo alterado e revalidar antes da integração. |
| Feedback é importado duas vezes | Reconhecer o hash já processado e apresentar a rodada existente. |
| Orçamento da tarefa termina | Parar novas chamadas produtivas, emitir checkpoint e manter disponíveis os comandos administrativos locais. |
| Reflexão ou retrospectiva fica sem reserva | Marcar coleta pendente ou indisponível e permitir retomada da operação experimental. |
| Sessão foi perdida antes da reflexão | Registrar indisponibilidade ou reconstrução identificada, com seu contexto e custo. |
| Proposta experimental sugere mudar o harness | Salvar evidência, hipótese e experimento proposto para revisão humana. |
| Um dos projetos termina antes do outro | Congelar a versão entregue e manter o preview disponível enquanto a outra trilha conclui. |

## 10. Lista de tarefas e sequência de execução

Os itens marcados possuem implementação ou evidência registrada. Os demais permanecem pendentes. Cada bloco termina com uma conferência proporcional ao que foi alterado e um registro do resultado. Os commits de preparação, produto e eventuais correções do harness ficam identificáveis no histórico.

### P00 — Fixar baseline, escopo e protocolo

- [x] P00-01 Tiago cria e seleciona o branch `3-insights` antes da implementação do novo harness.
- [x] P00-02 Registrar commit e árvore aprovados de `pulsar-codex/`, especificações, design, regras e fixtures que formarão a base comum.
- [x] P00-03 Registrar os commits de origem das peças Codex e Claude, incluindo as melhorias pós-etapa 2.
- [ ] P00-04 Inventariar arquivos e estado que serão reaproveitados, preservando alterações locais existentes.
- [x] P00-05 Fixar o escopo das duas tarefas coesas da etapa 3 e a matriz requisito → tarefa → critério → evidência.
- [ ] P00-06 Definir tetos separados de preparação, execução do produto, comparações, reflexões e análise final, com total global autorizado.
- [ ] P00-07 Definir a matriz inicial de modelos por papel e os ensaios planejados, incluindo os limites equivalentes de cada candidato.

**Saída do bloco** — Manifesto da base e protocolo preliminar do experimento, com escolhas e limites registrados.

### P01 — Criar a estrutura e os contratos

- [x] P01-01 Criar `harness-unified/` com a base TypeScript reaproveitada do Codex e scripts operacionais consistentes.
- [x] P01-02 Criar `pulsar-unified/` e `pulsar-factory/` a partir do mesmo conteúdo aprovado de aplicação.
- [x] P01-03 Atualizar os arquivos de instruções das novas trilhas com caminhos, escopo de edição, comandos e controle manual de branches.
- [ ] P01-04 Criar schemas versionados para configuração, plano, tarefa, candidato, tentativa, turno, chamada, evento, gate e comparação.
- [ ] P01-05 Criar schemas de feedback, questões humanas, reflexão, retrospectiva e exportação da factory.
- [x] P01-06 Implementar precedência da configuração por projeto, etapa e tarefa, validando participantes e julgadores distintos.
- [ ] P01-07 Preparar um executor simulado com respostas de sucesso, falha, interrupção e julgamento para exercitar o ciclo completo.

**Saída do bloco** — Estrutura executável e contratos compartilhados pelos módulos.

### P02 — Implementar persistência JSON e migração

- [ ] P02-01 Implementar o gravador exclusivo de eventos, trava, heartbeat e IDs idempotentes.
- [ ] P02-02 Implementar plano versionado e reconstrução de `state.json` e `calls.jsonl` a partir do histórico.
- [ ] P02-03 Implementar escritas atômicas, sincronização crítica, checkpoint de sequência e recuperação de cauda incompleta.
- [ ] P02-04 Implementar os métodos tipados de estado usados pelo controlador, CLI, relatórios e painel.
- [ ] P02-05 Substituir os acessos SQL herdados em todos os caminhos ativos do unified e retirar a dependência de SQLite desse runtime.
- [x] P02-06 Importar o espelho JSON da execução Codex, verificando atualidade e contagens antes da importação.
- [ ] P02-07 Preservar aprovações herdadas, decisões, custos confirmados, reservas incertas e referências dos artefatos originais.
- [ ] P02-08 Distinguir histórico herdado e consumo do experimento novo nos relatórios e na política financeira configurada.
- [ ] P02-09 Verificar repetição idempotente da importação e equivalência entre projeções originais e importadas.
- [ ] P02-10 Definir o que será versionado no Git e o que ficará como runtime, com exportação de evidências redigidas no fechamento.

**Saída do bloco** — Estado consultável em JSON/JSONL, migração conferida e retomada consistente.

### P03 — Implementar orçamento e contabilidade

- [ ] P03-01 Implementar cálculo em microdólares e semântica normalizada de entrada, saída, leitura e escrita de cache por adapter.
- [ ] P03-02 Registrar modalidade de cobrança, preço usado, fonte e validade da cotação.
- [ ] P03-03 Reservar o custo de cada operação antes de executá-la, considerando candidatos e chamadas auxiliares.
- [ ] P03-04 Aplicar tetos por projeto, etapa, tarefa, candidato e finalidade conforme a configuração.
- [ ] P03-05 Implementar conciliação por uso reportado, evidência do provedor e correção financeira idempotente.
- [ ] P03-06 Manter exposição incerta comprometida até conciliação e mostrar seu efeito no saldo utilizável.
- [ ] P03-07 Reservar orçamento de reflexão e retrospectiva e permitir fechamento administrativo local com teto atingido.
- [ ] P03-08 Implementar alertas com valores e bloqueio prévio de nova chamada que excederia o limite autorizado.
- [ ] P03-09 Conferir os totais por chamada, papel, modelo, tarefa, etapa e projeto, incluindo os julgadores e candidatos descartados.
- [ ] P03-10 Aplicar limites efetivos de tokens, chamadas e consumo durante o turno, usando os controles do SDK, da CLI e do provedor disponíveis por rota. Registrar a cobertura e a exposição incerta de cada controle.

**Saída do bloco** — Contabilidade reconciliável e limites financeiros efetivos durante concorrência e retomada.

### P04 — Implementar adapters e ciclo de sessão

- [ ] P04-01 Adaptar o executor Pi ao contrato de turno, checkpoint, resultado congelado e encerramento explícito.
- [ ] P04-02 Incorporar o adapter Codex CLI e registrar a versão e os eventos disponíveis.
- [ ] P04-03 Validar continuação, ramificação ou encerramento após reflexão em cada rota e expor as capacidades efetivas.
- [ ] P04-04 Implementar cancelamento, timeout e preservação dos artefatos de trabalho parcial.
- [ ] P04-05 Implementar extração e validação local de respostas, com formatador limitado quando houver texto recuperável.
- [ ] P04-06 Classificar falhas de catálogo, credencial, quota, transporte, resposta vazia, schema, ferramenta e timeout.
- [ ] P04-07 Implementar probe por rota e papel usando o mesmo runtime de execução e um custo limitado registrado.
- [ ] P04-08 Implementar circuito de falha por rota, com motivo persistido e reentrada explícita após diagnóstico.
- [ ] P04-09 Padronizar request ID, erro redigido, uso, duração e referências aos transcripts.

**Saída do bloco** — Pi e Codex CLI prontos para execução, medição e coleta experimental de reflexão.

### P05 — Implementar worktrees, orquestração e recuperação

- [ ] P05-01 Criar worktrees destacadas a partir da base congelada, registrando projeto e candidato responsáveis.
- [ ] P05-02 Preparar dependências, portas, emuladores e credenciais de teste antes da primeira chamada produtiva.
- [ ] P05-03 Calcular diffs por `merge-base` e fingerprints dos arquivos efetivos da aplicação, incluindo arquivos novos.
- [ ] P05-04 Executar o grafo de tarefas e continuar tarefas independentes quando outra estiver bloqueada.
- [ ] P05-05 Separar falha técnica, reprovação de gate, reprovação de revisão e ausência de progresso nos limites de execução.
- [ ] P05-06 Interromper repetição da mesma assinatura na segunda ocorrência e acionar o diagnóstico adequado.
- [ ] P05-07 Implementar integração serializada do candidato escolhido, com revalidação após alteração da base.
- [ ] P05-08 Persistir os passos de integração para reconhecer uma operação concluída antes de um crash.
- [ ] P05-09 Preservar candidatos interrompidos e alternativas avaliadas até o fim da avaliação humana, com arquivo do patch e instrução de reprodução.
- [ ] P05-10 Implementar pausa, parada e retomada a partir da fase correta, conferindo processo, branch, revisão e reservas.
- [ ] P05-11 Registrar tempo ativo e tempo de espera sem somar a pausa humana entre retomadas.

**Saída do bloco** — Tarefas executáveis do início à integração, com recuperação e isolamento no monorepo.

### P06 — Implementar gates, revisões e reparos

- [ ] P06-01 Configurar gates por tarefa e suíte final, reaproveitando os comandos existentes da aplicação Codex.
- [ ] P06-02 Preparar testes comuns dos duelos com lint, formato, tipos e execução compatível com o estado da base.
- [ ] P06-03 Implementar verificação de integridade dos critérios e dos testes, incluindo alterações em dependências ou scripts usadas para mascarar uma falha.
- [ ] P06-04 Implementar revisão funcional com achados por critério, arquivo, evidência e severidade.
- [ ] P06-05 Implementar revisão visual das rotas afetadas com fixture autenticada, dados sintéticos e espera por estado observável.
- [ ] P06-06 Incorporar privacidade por sentinelas, acessibilidade, layout mobile e regressão visual afetada.
- [ ] P06-07 Registrar cobertura efetiva quando o seletor de testes encontrar zero casos e manter os critérios pendentes visíveis.
- [ ] P06-08 Implementar `testRepair` com escopo restrito, revisão da intenção e limite de uma intervenção inicial por tarefa.
- [ ] P06-09 Versionar reparos dos testes comuns e reexecutar todos os candidatos sob a mesma versão.
- [ ] P06-10 Consolidar revisão por `major` e `blocker`, registrar pendências menores e diagnosticar vereditos incompletos.
- [ ] P06-11 Implementar gates vinculados à revisão e suas entradas, reutilizando evidência válida após retomada.

**Saída do bloco** — Verificação funcional e visual com tratamento das falhas que bloquearam as etapas anteriores.

### P07 — Implementar comparações e dois julgadores

- [ ] P07-01 Implementar os modos de papel com um modelo, comparação de vários modelos e fallbacks explícitos.
- [ ] P07-02 Entregar a cada candidato o mesmo plano, base, critérios e pacote de contexto, com manifestos individuais.
- [ ] P07-03 Implementar o pacote anônimo de avaliação, com ordem dos candidatos registrada por julgador.
- [ ] P07-04 Executar os dois julgadores de implementação em sessões independentes e guardar votos e evidências completos.
- [ ] P07-05 Implementar julgamento de múltiplos planos, testes, análises ou revisões pelo mesmo contrato de comparação.
- [ ] P07-06 Consolidar elegibilidade, avaliações e preferência provisória, incluindo empate, todos inadequados e evidência insuficiente.
- [ ] P07-07 Encaminhar divergências verificáveis para checagem objetiva e os casos restantes para decisão humana.
- [ ] P07-08 Retomar somente candidatos, revisões ou votos pendentes após uma interrupção.
- [ ] P07-09 Integrar o escolhido pelo fluxo normal e preservar as alternativas e a justificativa final.
- [ ] P07-10 Exercitar três ou mais candidatos com ordenação dos julgadores, pares humanos e consolidação conforme o protocolo congelado.

**Saída do bloco** — Duelo completo e comparação genérica de papéis com decisões rastreáveis.

### P08 — Implementar benchmark e relatórios

- [ ] P08-01 Registrar telemetria por chamada, turno, tentativa, candidato, modelo e papel com proveniência de cada medida.
- [ ] P08-02 Implementar atribuição de arquivos observados e de correções entre diferentes modelos.
- [ ] P08-03 Gerar agregações com tamanho de amostra, taxas de sucesso técnico, elegibilidade, preferência e aceite humano.
- [ ] P08-04 Gerar métricas de tempo e custo até primeira entrega e até aceite final, incluindo todo o custo de comparação.
- [ ] P08-05 Implementar acompanhamento dos achados dos revisores até confirmação ou contestação humana.
- [ ] P08-06 Exportar JSON/JSONL e relatório Markdown, com consultas `jq` documentadas para os principais recortes.
- [ ] P08-07 Validar soma dos relatórios, unidades de duração, custo de cache e identificação de chamadas auxiliares.
- [ ] P08-08 Registrar baseline, versão do harness e concorrência para explicar diferenças entre ensaios.

**Saída do bloco** — Benchmark detalhado reproduzível a partir dos artefatos da execução.

### P09 — Implementar CLI, painel e avaliação humana

- [ ] P09-01 Implementar os comandos curtos usando configuração local e `active.json`.
- [ ] P09-02 Implementar `unblock`, `retry` e `accept` com motivo, candidato, revisão e histórico preservados.
- [ ] P09-03 Criar feedback na raiz, parser determinístico, arquivo por rodada e importação idempotente.
- [ ] P09-04 Criar `human-corrections` com checklist delimitado e repropor o aceite na mesma etapa.
- [ ] P09-05 Implementar cores, linha vazia entre tarefas e identificação de logs paralelos.
- [ ] P09-06 Implementar `watch`, resumo de parada e próxima ação com os valores financeiros da etapa.
- [ ] P09-07 Adaptar o painel local para status, custos, evidências, candidatos e comparações.
- [ ] P09-08 Disponibilizar previews A/B ou servidores locais isolados e reset equivalente dos dados do roteiro.
- [ ] P09-09 Salvar as cinco perguntas, coletar respostas e vincular preferências e defeitos às revisões avaliadas.
- [ ] P09-10 Implementar a decisão final da comparação considerando gates, julgadores e resposta humana.
- [ ] P09-11 Emitir checkpoint com entregas, pendências, roteiro prático, dúvidas, riscos, links e comandos seguintes.

**Saída do bloco** — Tiago consegue acompanhar, comparar, corrigir e aprovar usando CLI, painel e arquivos próximos da raiz.

### P10 — Implementar reflexões e retrospectiva experimental

- [ ] P10-01 Definir prompt e schema das quatro perguntas finais, com evidências e possibilidade de ausência de observação.
- [ ] P10-02 Coletar reflexão ao fim dos turnos de implementação, correção, análise, revisão e julgamento, com custo incremental identificado.
- [ ] P10-03 Congelar resultado e diff antes da coleta e limitar a reflexão a texto com ferramentas desativadas.
- [ ] P10-04 Implementar ramificação ou encerramento da sessão para manter a continuação produtiva fora do turno de reflexão.
- [ ] P10-05 Registrar modo de contexto, checkpoint e motivos de falha ou indisponibilidade por rota.
- [ ] P10-06 Persistir os relatos e disponibilizar consulta por modelo, papel, tarefa e resultado.
- [ ] P10-07 Implementar `stageAnalyst` com métricas, reflexões, julgamentos e feedback humano consolidados.
- [ ] P10-08 Salvar propostas de melhoria com evidências, hipótese, impacto e forma de validação.
- [ ] P10-09 Verificar a política `observation_only` no roteador, no construtor de contexto e nos arquivos de instruções ativos.

**Saída do bloco** — Observações experimentais completas e retrospectiva disponíveis para leitura humana.

### P11 — Preparar a factory e a comparação externa

- [ ] P11-01 Fixar o commit da referência ZazenCodes e registrar os arquivos importados e suas origens.
- [ ] P11-02 Instalar a skill, agentes e scripts no ambiente da trilha factory, com escopo de projeto explícito no monorepo.
- [ ] P11-03 Adaptar a fila local da etapa, worktrees destacadas e integração manual ao branch selecionado por Tiago.
- [ ] P11-04 Configurar os comandos existentes do Pulsar, portas, emuladores, dados e referências de design nessa trilha.
- [ ] P11-05 Registrar o diff das adaptações e validar o fluxo de intake até resultado pronto para aceite humano.
- [ ] P11-06 Exportar a telemetria da factory para o protocolo comum, incluindo custo e tokens do orquestrador quando observáveis.
- [ ] P11-07 Criar cenários e expectativas externos de aceite para o motor estatístico e o dashboard.
- [ ] P11-08 Criar a rubrica de revisão externa dos dois diffs desde a base comum, com dois avaliadores independentes.
- [ ] P11-09 Preparar comparação humana cega dos projetos completos e registro de primeira entrega e versão aceita.
- [ ] P11-10 Registrar interferência de concorrência local, condições de execução, intervenção manual e retrabalho nas duas trilhas.

**Saída do bloco** — Duas trilhas prontas para executar a mesma etapa e receber avaliação externa equivalente.

### P12 — Verificar a preparação e liberar a execução real

- [ ] P12-01 Executar os testes de contratos, projeções, custos, comparações e parser ao final do bloco de implementação correspondente.
- [ ] P12-02 Exercitar o fluxo completo com executor simulado, dois candidatos, dois julgadores, reflexão, decisão humana e correção.
- [ ] P12-03 Exercitar crashes após reserva, resposta, voto e integração, conferindo retomada e idempotência.
- [ ] P12-04 Exercitar diffs no monorepo com branch avançando, alterações externas e arquivos novos, preservando o índice de terceiros.
- [ ] P12-05 Exercitar reparo de teste comum, disputa de julgadores, falha de setup visual e circuito de rota indisponível.
- [ ] P12-06 Fazer probes pagos limitados das rotas selecionadas e guardar capacidade, custo e resultado do contrato.
- [ ] P12-07 Executar as conferências finais de lint, tipos, testes e build do harness, uma vez concluído o bloco total preparado.
- [ ] P12-08 Escrever README, comandos, esquema dos dados e procedimentos de recuperação, migração, avaliação e fechamento.
- [ ] P12-09 Criar o commit da preparação e registrar a versão do harness, da factory adaptada e do protocolo que serão usados.

**Marco M1** — Harness implementado, recuperação exercitada, rotas verificadas e duas trilhas prontas para executar `3-insights`.

### P13 — Executar a etapa 3 e concluir a validação real

- [ ] P13-01 Confirmar o branch selecionado e congelar a matriz definitiva de modelos, tarefas, julgadores e tetos antes da largada.
- [ ] P13-02 Executar o motor estatístico com os candidatos definidos, testes de fronteira e duas avaliações independentes.
- [ ] P13-03 Executar o dashboard com variedade adicional de modelos e comparação de revisores conforme a matriz do experimento.
- [ ] P13-04 Executar a mesma etapa na factory, mantendo versões e dados de cada trilha identificados.
- [ ] P13-05 Coletar reflexões de cada participante e salvar razões para coletas indisponíveis.
- [ ] P13-06 Apresentar as alternativas A/B previstas e incorporar as respostas humanas às decisões dos duelos.
- [ ] P13-07 Fechar os gates integrados de cada projeto, publicar ou disponibilizar previews e salvar a primeira entrega.
- [ ] P13-08 Processar os ajustes humanos na mesma etapa e salvar a versão aceita de cada projeto.
- [ ] P13-09 Executar os cenários externos comuns e a revisão cega de código das duas trilhas.
- [ ] P13-10 Coletar a avaliação humana final dos dois projetos e relacionar defeitos aos candidatos e às revisões.
- [ ] P13-11 Gerar as retrospectivas e a comparação final de qualidade, custo, tempo, confiabilidade e esforço humano.
- [ ] P13-12 Conciliar despesas possíveis e registrar explicitamente as exposições financeiras que continuarem incertas.
- [ ] P13-13 Conferir rastreabilidade dos critérios AC-001 a AC-020 e documentar os resultados efetivamente observados.
- [ ] P13-14 Fazer os commits de produto e das evidências de fechamento e registrar a aprovação final da etapa por Tiago.
- [ ] P13-15 Consolidar as propostas de evolução do harness para a revisão seguinte, mantendo a versão usada no experimento identificável.

**Marco M2** — Novo harness validado em uso real, etapa 3 concluída nas duas trilhas, benchmark e avaliação humana disponíveis, retrospectivas salvas.

### Critério de conclusão integral

O plano estará concluído quando os blocos P00 a P13 tiverem evidências de execução e os critérios AC-001 a AC-020 estiverem conferidos. O fechamento deve permitir reproduzir uma tarefa, consultar todas as chamadas e entender cada escolha de implementação a partir dos arquivos salvos.

Escolhas de implementação sugeridas neste documento incluem a estrutura interna de módulos, os nomes de comandos, o uso de uma fila local na factory e os contratos de sessão. Elas podem ser ajustadas durante a implementação, preservando os requisitos e registrando a decisão no plano versionado. A matriz de modelos e os valores dos tetos serão definidos antes das chamadas pagas de cada bloco.

## 11. Fontes e documentos relacionados

- [Melhorias recentes do Claude](../harness-claude/observacoes/melhorias-pos-etapa-2.md).
- [Observações do Claude na etapa 2](../harness-claude/observacoes/etapa-2.md).
- [Orquestrador Claude](../harness-claude/harness/src/orchestrator.ts), [revisões](../harness-claude/harness/src/evaluator.ts), [Git](../harness-claude/harness/src/git.ts) e [feedback](../harness-claude/harness/src/checkpoint.ts).
- [Observer da etapa 2](../observer-agy/e-etapa-2-registro.md) e [checkpoints e interação humana](../observer-agy/b-checkpoint-e-relatorios.md).
- [Retrospectiva Codex da etapa 2](../harness-codex/docs/retrospectiva-2-registro.md).
- [Requisitos rastreáveis do Pulsar](../harness-codex/docs/Pulsar_Requisitos_Rastreaveis.md), [especificação funcional](../docs/Pulsar_Especificacao_Completa.md) e [arquitetura do produto](../docs/Pulsar_Arquitetura_e_Implementacao.md).
- [Estado e espelho JSON do Codex](../harness-codex/src/state/store.ts), [executor Pi](../harness-codex/src/executors/pi.ts) e [relatórios](../harness-codex/src/reports/generator.ts).
- [README da factory](https://github.com/zazencodes/zazencodes-season-3/blob/main/src/software-factory-claude-code-v2/README.md).
- [Desenho da factory](https://github.com/zazencodes/zazencodes-season-3/blob/main/src/software-factory-claude-code-v2/DESIGN.md), [skill de referência](https://github.com/zazencodes/zazencodes-season-3/blob/main/src/software-factory-claude-code-v2/.claude/skills/factory/SKILL.md) e [script de estado e integração](https://github.com/zazencodes/zazencodes-season-3/blob/main/src/software-factory-claude-code-v2/factory/bin/job).

## Registro de implementação do comando produtivo

Em 2026-11-18, as tarefas statistics e dashboard foram enriquecidas com 15 e 11 critérios e snapshots por hash das três fontes oficiais. O CLI recebeu run, resume e accept, e o runtime recebeu adapters Pi e Codex CLI, worktrees destacadas, gates e chamada de dois julgadores. A configuração inicial usa quatro rotas Pi do catálogo local e teto global autorizado de US$ 12. A coleta da reflexão Pi encerra a sessão após salvar o relato.

Tipos, lint, oito testes, build e validação das fontes passaram. A execução produtiva com provedores será iniciada pelo Tiago. A primeira execução real e a validação integral dos blocos correspondentes permanecem pendentes no checklist. A coleta estruturada de feedback humano, o painel e a factory ainda precisam dos blocos previstos.


## Decisões posteriores — 27/11/2026

O [plano experimental da próxima etapa](../harness-unified/docs/experimentos-proxima-etapa.md) registra a matriz GLM/Terra/Gemini, controle de modelos caros, famílias externas de julgadores, tempo extensível e checagem de tamanho. Resultados e manifestos da etapa 3 ficam preservados; revisar o próximo plano antes de congelar e executar.
