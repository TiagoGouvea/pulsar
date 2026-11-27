# Harness unificado

- Implemente o plano em `../spec/spec-architecture-harness-unified.md` e registre somente itens efetivamente verificados.
- O branch de etapa é selecionado pelo Tiago. Worktrees de candidatos usam HEAD destacado.
- Estado e configuração usam JSON/JSONL. Preserve custos, aprovações e histórico importado.
- Workers escrevem somente na aplicação alvo. O controlador grava o estado.
- Reflexões e retrospectivas são experimentais e ficam fora dos prompts produtivos.
- Valide cada bloco concluído. Preserve alterações existentes e use caminhos explícitos nos commits.
- Código, tipos e comentários em inglês. Documentação e mensagens em português.
- Ao encontrar ou corrigir um problema da etapa 3, atualize `../evaluations/3-insights/problems.json` e o relatório `PROBLEMAS.md` na mesma pasta. Preserve o ID nas reincidências, registre evidências e conserve os problemas resolvidos no histórico.
- No fechamento da etapa 3, confira todos os incidentes e notas de validação desse registro e apresente a contagem, a lista completa, o estado de cada item, as intervenções e os custos confirmados ou incertos conhecidos. Relacione o registro à retrospectiva e à comparação final das trilhas.

- Ao finalizar qualquer alteração, informe explicitamente se o Tiago deve ou não executar `resume` e o comando correspondente quando for apropriado. A execução produtiva continua sendo iniciada pelo Tiago.
