# Harness unified

Implementação em andamento do plano em `../spec/spec-architecture-harness-unified.md`.

## Bloco disponível

O bloco inicial fornece configuração JSON validada, precedência por etapa e tarefa, plano com dependências, histórico JSONL com gravador exclusivo, importação do espelho Codex, reserva e conciliação financeira e consolidação de dois julgadores. O CLI também exercita o fluxo sintético de dois candidatos até a preparação das perguntas humanas.

```sh
yarn install
yarn harness validate
yarn harness import ../harness-codex/.harness/runs/run-mvnyl7vo-04a32244/state.json
yarn harness status
yarn harness costs
yarn harness simulate
yarn verify
```

O ambiente atual compartilha temporariamente `node_modules` com `harness-codex` por um link local ignorado pelo Git. Uma instalação nova usa o `package.json` desta pasta.

A configuração entregue usa participantes `fake` e orçamento zero. A simulação grava resultados explicitamente sintéticos em `.harness/runs/simulation/`. A importação conserva o snapshot completo em `.harness/runs/preparation/inherited.json`, separado dos gastos novos. A origem também fica registrada por hash no histórico.

## Continuação da implementação

Permanecem pendentes os adapters reais Pi e Codex CLI, a execução produtiva em worktrees, os gates, a coleta real de reflexões, o painel, os comandos de aceite, a integração da factory e a execução comparativa da etapa 3. A simulação atual verifica o controle local e usa vereditos e reflexões sintéticos.

As duas aplicações foram copiadas da base Codex. A configuração de portas, emuladores e serviços deve ser isolada no bloco de preparação dos ambientes antes de executar as trilhas em paralelo.

## Recuperação e consulta

O histórico `events.jsonl` é append-only. As reservas são persistidas antes das chamadas. Uma operação repetida conserva seu ID e conteúdo. Uma conciliação com conteúdo diferente exige investigação.

Ao abrir o armazenamento, o PID da trava é conferido. Um processo ativo impede outro gravador. Uma cauda incompleta do histórico é guardada em arquivo para inspeção e a recuperação recebe evento próprio. Corrupção no meio do histórico interrompe a abertura com o arquivo preservado.

```sh
jq 'select(.type == "budget.reserved")' .harness/runs/preparation/events.jsonl
jq '.mirror.approvals' .harness/runs/preparation/inherited.json
jq '.questions' .harness/runs/simulation/comparisons/statistics/comparison.json
```

## Verificação do bloco inicial

Tipos, lint, seis testes e build aprovados em 2026-11-18. Importação real do snapshot Codex executada, com 15 tarefas e sete aprovações preservadas. A simulação das duas tarefas da etapa 3 chegou à fase `simulation_awaiting_human`.
