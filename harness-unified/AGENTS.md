# Harness unificado

- Implemente o plano em `../spec/spec-architecture-harness-unified.md` e registre somente itens efetivamente verificados.
- O branch de etapa é selecionado pelo Tiago. Worktrees de candidatos usam HEAD destacado.
- Estado e configuração usam JSON/JSONL. Preserve custos, aprovações e histórico importado.
- Workers escrevem somente na aplicação alvo. O controlador grava o estado.
- Reflexões e retrospectivas são experimentais e ficam fora dos prompts produtivos.
- Respostas estruturadas inválidas devem passar primeiro pelo json-llm-repair local. Sempre registrar casos não resolvidos, incluindo falha de sintaxe, contrato ou preservação dos achados, com versão, modelo, tarefa, resposta original, saída e erro. Manter os casos privados em json-repair/cases e o índice unresolved.json dentro da execução. Não substituir a biblioteca por um reparo específico sem registrar sua tentativa e seu resultado.
- Valide cada bloco concluído. Preserve alterações existentes e use caminhos explícitos nos commits.
- Ao distribuir tarefas de uma etapa nova, atribua weightPercent por escopo relativo, somando 100%, e confira com plan-check. Não exigir estimativa de tempo. Em ensaios já fixados, usar metadados task-weights.json separados, documentar a mudança da métrica e preservar plano, prompts e hashes experimentais.
- Código, tipos e comentários em inglês. Documentação e mensagens em português.
- Ao encontrar ou corrigir um problema da etapa 3, atualize `../evaluations/3-insights/problems.json` e o relatório `PROBLEMAS.md` na mesma pasta. Preserve o ID nas reincidências, registre evidências e conserve os problemas resolvidos no histórico.
- No fechamento da etapa 3, confira todos os incidentes e notas de validação desse registro e apresente a contagem, a lista completa, o estado de cada item, as intervenções e os custos confirmados ou incertos conhecidos. Relacione o registro à retrospectiva e à comparação final das trilhas.

- Ao finalizar qualquer alteração, informe explicitamente se o Tiago deve ou não executar `resume` e o comando correspondente quando for apropriado. A execução produtiva continua sendo iniciada pelo Tiago.
- Ao encerrar um diagnóstico ou ajuste, sempre informar o próximo passo com comandos completos para copiar. Distinguir teto total da etapa de limite individual por ator; não sugerir aumento global quando o bloqueio for individual.
- Ao encerrar validação local com candidatos pendentes, explicitar a ação humana e calcular a reserva do trabalho restante: saldo, adicional, novo teto proposto e comandos. Não orientar apenas resume quando faltar verba; não reservar novamente candidatos já validados nem bloquear recuperação de parciais como se fossem novas implementações.
- Planejar o bloco financeiro completo até o próximo aceite/esgotamento das duas correções por candidato, incluindo os julgamentos posteriores. Não pedir orçamento apenas para uma correção isolada. A margem auxiliar é opcional e não pode consumir o saldo protegido dos passos obrigatórios. Nunca elevar o teto automaticamente.
- Reutilizar achados individuais somente quando tarefa/critérios, revisão/evidências, gates/contratos, modelo e raciocínio coincidirem; atualizar a preferência comparativa em cada novo par. Preservar os originais e auditar importações legadas.
- Conciliar reservas somente com cobranças comprovadas e rastreio completo; preços do catálogo e totais estimados do SDK não são comprovantes. Conciliação incompleta, falha do provedor, BYOK ou cobrança agregada sem vínculo mantêm a reserva incerta. --check/--gates-only/--recover-only continuam locais e sem consultas financeiras externas.

- Nas orientações finais do terminal, iniciar ações do humano com 👤 e ações técnicas do agente orquestrador com 🤖. Explicitar quando a execução terminou aguardando análise do agente, sem transferir essa análise ao humano ou sugerir que um agente foi iniciado automaticamente.

- Julgadores recebem Markdown versionado da aplicação e fontes oficiais da tarefa nos pacotes v2. Distinguir documentos da base aprovada de histórico e alterações/propostas do candidato; um candidato não pode autoaprovar ADRs ou relaxar os próprios critérios. Fixar versão no manifesto e preservar pacotes v1 em tarefas iniciadas.
- Propostas de ADR vindas das reflexões são experimentais, com proveniência e aprovação humana obrigatória. Mantê-las fora dos prompts produtivos e não converter sugestão em regra automaticamente. Não criar chamada extra ao modelo para gerar propostas; usar a reflexão já disponível.

- ADRs aceitos são obrigatórios: aplicação em [../docs/adr/application/README.md](../docs/adr/application/README.md), harness em [docs/adr/README.md](docs/adr/README.md). Leia os do respectivo escopo antes de implementar/revisar. O controlador entrega a mesma régua da aplicação aos candidatos e avaliadores, fixa conteúdo/hash por tarefa e registra aderência por ADR; não aplicar normas novas retroativamente.
- Nas avaliações, distinguir conforme, violado, não aplicável e evidência insuficiente, citando arquivos/trechos. Não presumir obediência se o julgador omitir a avaliação. Violação explícita gera achado major, sem apagar o parecer original. Falta de evidência não deve virar uma correção paga automática.
