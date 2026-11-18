# Harness unificado

- Implemente o plano em `../spec/spec-architecture-harness-unified.md` e registre somente itens efetivamente verificados.
- O branch de etapa é selecionado pelo Tiago. Worktrees de candidatos usam HEAD destacado.
- Estado e configuração usam JSON/JSONL. Preserve custos, aprovações e histórico importado.
- Workers escrevem somente na aplicação alvo. O controlador grava o estado.
- Reflexões e retrospectivas são experimentais e ficam fora dos prompts produtivos.
- Valide cada bloco concluído. Preserve alterações existentes e use caminhos explícitos nos commits.
- Código, tipos e comentários em inglês. Documentação e mensagens em português.
