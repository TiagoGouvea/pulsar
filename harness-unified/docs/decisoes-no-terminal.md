# Pausas e decisões no terminal

## Avaliação técnica e avaliação visual

`curation-storage` não entrega interface nova. A saída encaminha código, gates, evidências e pareceres ao agente orquestrador; o humano decide sobre a integração após a recomendação técnica. As demais tarefas mantêm a avaliação funcional/visual. Essa distinção é uma política de apresentação, sem modificar o plano fixado, os critérios, os custos ou os julgamentos.

Novos documentos de storage são formulários de parecer técnico do agente, sem comandos de preview. Documentos humanos existentes não são sobrescritos, preservando o feedback dos pedidos anteriores. Não há início automático de um agente nem integração automática.

Situação atual: [A aprovado pelos dois julgadores e recomendado pelo orquestrador](../../evaluations/4-curadoria/PARECER-FINAL-STORAGE-A.md). O próximo comando do operador é `yarn harness accept curation-storage A`, sem modelos. As seções seguintes documentam os fluxos de pausa e revisão; não é necessário repeti-los para esta entrega aprovada.

`run`, `resume`, `revise` e `review` abrem um menu nos bloqueios conhecidos quando há terminal interativo. Enquanto o menu aguarda, não há modelo trabalhando. O parcial e o histórico já estão salvos.

As orientações finais identificam o responsável pela próxima ação:

- **👤 Humano:** avaliar o resultado, autorizar gastos/alterações ou executar um comando no terminal.
- **🤖 Agente orquestrador:** conferir achados, diagnosticar problemas e preparar correções ou o direcionamento técnico.

Quando a próxima ação é técnica, o final informa que aguarda o agente e que nenhuma análise técnica é exigida do humano. O emoji identifica a responsabilidade; não inicia automaticamente outro agente. As opções e confirmações do menu são ações do humano.

A análise técnica do pedido anterior de curation-storage está registrada em [ANALISE-PARECERES-STORAGE-A.md](../../evaluations/4-curadoria/ANALISE-PARECERES-STORAGE-A.md). A continuação atual usa uma segunda correção manual de A e o comando `review`, sem novo implementador.

## Reavaliar uma correção manual

🤖 O agente prepara a correção, registra sua autoria manual em commit na worktree, escreve `revisao-manual-<tarefa>-<candidato>.md` e executa `review --gates-only`. A revisão Git deve estar limpa. O pedido é identificado pelo conteúdo do direcionamento e pelo commit completo. Não altere o formulário humano antigo para tentar reaproveitar um pedido concluído.

👤 Depois da preparação local, confira a reserva e autorize os julgadores:

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness review curation-storage A --check
yarn harness review curation-storage A
```

`review` bloqueia implementadores. Reutiliza a validação preparada para o mesmo pedido/commit; `--gates-only` força os testes locais e não cria reservas. A preparação local não abre uma revisão paga, permitindo corrigir e registrar outro commit se os gates falharem. `--recover-only` recupera respostas já salvas do mesmo pedido, sem modelos. Os achados antigos e o outro candidato são preservados. O resultado manual não é atribuído ao GLM no benchmark.

Novos pedidos destacam o commit e os resultados atuais dos gates, identificando o feedback anterior como histórico. Pedidos já iniciados preservam o contexto antigo para manter o vínculo das respostas pagas. Code=0 não substitui os critérios funcionais, e a autorização de assertions não constitui aprovação da entrega.

Quando houver um pedido de revisão pendente e autorizado, a continuação segue este formato:

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness revise curation-storage A --check
yarn harness revise curation-storage A
```

Quando a pausa for por alteração de testes, escolha **3** para autorizar as alterações dos testes desta revisão e continuar. Não há etapa obrigatória de abrir diferenças no terminal. A aprovação pede `sim`. O implementador deste pedido já foi iniciado anteriormente e não será chamado novamente; depois da aprovação, rodam os gates e os julgamentos pendentes.

## Decisões disponíveis

Antes das opções, um parágrafo separado explica por que o processo parou, o que você precisa avaliar e o efeito de continuar. A aprovação das mudanças nos resultados esperados dos testes libera a revalidação; a entrega continua dependendo dos gates, julgamentos e aceite final. O resumo financeiro não repete o planejamento completo.

| Bloqueio | Decisões |
|---|---|
| Portas ocupadas nos emuladores/testes | Encerrar o preview anterior no terminal correspondente; repetir somente a validação local; salvar e sair. Sem opção de correção paga. |
| Assertions alteradas | Autorizar alterações da revisão exata; validar localmente; salvar e sair |
| Limite individual de custo ou tempo | Selecionar 4 autoriza e aplica a alteração indicada, sem pedir sim novamente; validar o parcial; sair |
| Saldo insuficiente da etapa | Selecionar 4 autoriza e soma o adicional indicado ao teto, sem pedir sim novamente; validar localmente; sair |
| Mesma falha sem mudança na aplicação | Autorizar a próxima correção ainda disponível; validar localmente; sair |
| Gates/julgamentos encerrados sem candidato elegível | Examinar o resultado; validar localmente; sair e preparar revisão explícita |

As duas correções automáticas continuam sendo o máximo compartilhado por candidato. O menu não zera contagens e não cria outro pedido de revisão. A aprovação de testes não autoriza remover arquivos existentes nem acrescentar skip/todo/only; gates e julgadores continuam obrigatórios.

A escolha 4 já é a autorização para a alteração financeira ou de tempo exibida. Não há a pergunta duplicada “Aplicar a alteração indicada e continuar? Digite sim”. A decisão e a alteração continuam registradas. Processos já iniciados carregaram o código anterior; a remoção vale a partir da próxima execução, sem necessidade de interromper um run em andamento.

## Execução por agentes

O menu abre somente quando stdin e stdout são TTY e não há flag que desabilite a interação. Um agente pode responder se sua ferramenta mantiver uma sessão de terminal interativa e permitir enviar entradas. Isso depende da ferramenta de execução, não apenas do nome do modelo ou do agente.

Para agentes e scripts, prefira `--non-interactive`: nos bloqueios conhecidos o harness salva o estado, imprime motivo e comandos equivalentes e encerra sem aguardar entrada. O agente pode analisar esse resultado e executar a continuação dentro da autorização recebida. `budget add`, `limits set` e `approve-tests` já são comandos diretos, sem menu. A remoção da pergunta duplicada não concede autorização automática para ampliar gastos.

Exemplo de retomada automatizada de uma tarefa que ainda esteja pendente:

```sh
yarn harness resume <taskId> --non-interactive
```

Sair mantém o checkpoint. `--check`, `--recover-only`, `--gates-only` e `--non-interactive` não abrem o menu. Em scripts, redirecionamento ou CI, o processo imprime o motivo, os valores e os comandos para copiar e termina com falha quando bloqueado. `--recover-only` continua sem inferência; `--gates-only` continua sem implementadores ou julgadores.

O json-llm-repair 0.1.5 roda primeiro quando a resposta estruturada de um julgador é inválida. O resultado precisa passar no contrato e preservar os campos/valores literais, incluindo evidências. A validação do harness é independente do schema opcional da biblioteca. Valores ausentes e posições vazias não são preenchidos. Os fallbacks específicos anteriores permanecem limitados aos casos já documentados.

Tentativas não resolvidas pela biblioteca são registradas em json-repair/cases dentro da execução; unresolved.json indexa os casos para manutenção. Sintaxe, contrato e alteração de conteúdo recebem categorias diferentes. O caso contém resposta original integral, saída ou erro do parser, versão, modelo, papel, tarefa e chamada. Mesmo um fallback bem-sucedido mantém o caso não resolvido pela biblioteca. O terminal informa o ID curto; os eventos registram caminhos e hashes. Não há envio automático, nova chamada paga ou duplicação no replay. O modo offline para se outro julgador ainda não respondeu, sem iniciar a chamada pendente.

```sh
# Somente validação local do pedido humano já iniciado:
yarn harness revise curation-storage A --gates-only

# Saída apropriada para scripts/CI:
yarn harness revise curation-storage A --non-interactive
```

## Quando a revisão já terminou

“Pedido concluído” significa que o processamento terminou; não significa aprovação. O resultado final informa separadamente os gates e os julgamentos. Se os pareceres reprovaram a entrega, o próximo passo é conferir os achados e definir correções antes da avaliação manual da funcionalidade. Para outra correção, atualize o direcionamento no formulário e consulte --check.

A opção 2 e o comando abaixo repetem efetivamente as verificações locais, mesmo após o encerramento da revisão, preservando os pareceres e sem chamar modelos:

```sh
yarn harness revise curation-storage A --gates-only
```

## Limites individuais e teto total

### Final da validação local com candidatos pendentes

Quando A já passou e B ainda não foi implementado, o final de `--gates-only` calcula o bloco restante: implementação de B, julgamentos e correções ainda permitidas com seus julgamentos posteriores. Não reserva outra implementação inicial de A. A margem auxiliar é opcional; a falta dela não bloqueia o essencial já financiado.

A saída informa o trabalho restante, a reserva planejada, o saldo disponível, o adicional necessário e o novo teto proposto. Se faltar saldo, começa a orientação com “Você precisa decidir se autoriza acrescentar…” e imprime `budget add` com o valor exato, seguido do comando de retomada. Também explica como deixar salvo sem continuar. Se o saldo bastar, pede explicitamente para iniciar a continuação e não sugere aumento.

`resume --check` apresenta o mesmo planejamento do bloco. A retomada produtiva bloqueia antes de uma chamada paga se faltar saldo para o bloco essencial restante. Recuperação de candidatos já iniciados mantém a validação dos parciais antes de qualquer chamada paga, sem cobrar outra implementação completa quando o código já está preservado. Nenhum limite muda sem ação do operador.

Os valores representam exposição máxima, não cobrança prevista, e incluem apenas as correções que ainda cabem no limite de duas por candidato. Chamadas dispensadas não criam reservas. Se a validação foi feita com `CI=1`, o comando sugerido preserva essa configuração. [Política completa, reaproveitamento de pareceres e conciliação](blocos-financeiros-e-retomada.md).

O teto da etapa permanece em **US$ 5**. O limite padrão de correção permanece **US$ 0,25 / 10 min**, agora configurável. Nenhum valor foi aumentado por esta implementação.

Para definir limites de chamadas futuras, sem chamar modelos:

```sh
# Correções automáticas de um implementador:
yarn harness limits set coder-a repair cost 0.40
yarn harness limits set coder-a repair time 15

# Revisões solicitadas pelo humano:
yarn harness limits set coder-a human-revision cost 0.40

# Turno normal de implementador ou julgador:
yarn harness limits set judge-b primary cost 0.30

# Teto TOTAL da etapa, somente se necessário:
yarn harness budget add 0.50
```

Os exemplos são alternativas, não uma sequência para executar integralmente. O menu propõe custo com margem de 50% sobre a estimativa observada, no mínimo US$ 0,05 acima do limite anterior, arredondado para cima em US$ 0,05; para tempo, propõe mais cinco minutos. São propostas sujeitas à sua confirmação e ao saldo da etapa, sem garantia de conclusão.

`corrections` em harness.config.json permite defaults, overrides por papel (`repair` / `human-revision`), por alias em `models` e por combinação papel+alias em `overrides`. A combinação específica prevalece. Os limites de `models.<alias>` controlam o turno normal. Mudanças operacionais preservam e versionam o manifesto anterior; identidade dos modelos, tarefa e fontes continuam fixadas. Mudanças no custo de um ator normal exigem um evento explícito do comando `limits set` para retomar o ensaio.

Reservas pendentes continuam separadas de cobranças conciliadas. Se o provedor retornar uso acima da reserva, a exposição adicional é registrada, sem liberar saldo ou declarar cobrança conciliada. O limite não é uma barreira exata de faturamento: o custo efetivo de uma requisição fica conhecido depois do retorno. O controlador impede outra requisição primária quando o consumo observado já atingiu o limite.

## Prevenção e aproveitamento do resultado

**Ambiente antes de modelos.** O controlador verifica as portas de `firebase.test.json`, incluindo websocket, e `E2E_PORT` do script E2E antes de iniciar implementações ou correções. Repete a verificação antes dos gates que usam emuladores. Não mata processos nem troca portas automaticamente. Um conflito que ocorra depois da checagem também é reconhecido pela mensagem de inicialização do Firebase, preservado nos logs e apresentado como bloqueio de ambiente, sem chamar um implementador para corrigi-lo.

Ao retomar, gates antigos que falharam por portas são reexecutados localmente antes de outra correção. `--gates-only` valida os candidatos existentes e informa quais ainda não foram implementados; não cria esses candidatos nem chama modelos. Depois de encerrar o preview anterior com Ctrl+C:

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness resume curation-like --gates-only --non-interactive
```

Somente após a validação local, o operador pode continuar a execução produtiva com `yarn harness resume curation-like`. Rodadas antigas e reservas já consumidas não são apagadas; um diagnóstico posterior registra a origem de infraestrutura separadamente da qualidade do modelo.

**Contrato antecipado.** `contractGates` define um comando local e arquivos obrigatórios por tarefa. Para curation-storage e curation-like, o teste do repositório real contra as regras do emulador roda antes de TypeScript, lint, suíte completa, build e E2E. Se faltar o teste ou ele falhar, os demais gates desse candidato não rodam. A proteção de assertions continua sendo verificada primeiro. Em tarefas novas que gravem dados, configure um contrato correspondente; não é inferido automaticamente para qualquer recurso.

**Sem progresso.** Após uma correção, o harness compara as causas dos gates e os arquivos alterados. A mesma falha sem mudança fora de testes, relatórios ou configuração de testes provoca pausa antes de outra rodada paga. Timestamps, caminhos voláteis e identificadores de RPC são normalizados. Isso detecta o caso de acrescentar apenas um probe; não prova que toda alteração de produção atacou a causa correta.

**Resposta completa acima do limite.** Quando o retorno final está completo (`stopReason=stop`) e o limite atingido foi financeiro, o texto e o excesso são preservados. A implementação continua dependendo dos gates; o julgamento continua dependendo do parser/schema. Não há repetição nem reflexão adicional nessa situação. Respostas truncadas, abortadas e erros de provedor continuam bloqueadas.

## Auditoria

Eventos JSONL da etapa registram `operator.decision`, `operator.limit_changed`, `candidate.repair_progress`, `candidate.no_progress`, `call.completed_over_limit`, `budget.exposure_increased` e as revisões operacionais do protocolo. Não são apagados os custos, falhas, julgamentos ou intervenções anteriores.

A correção local de A permanece identificada separadamente em [INTERVENCAO-MANUAL-STORAGE-A.md](../../evaluations/4-curadoria/INTERVENCAO-MANUAL-STORAGE-A.md). Estes ajustes do controlador não transformam aquela entrega em sucesso autônomo do GLM.

## Verificação desta implementação

Atualização da continuação manual: o harness passou em 129 testes e nas verificações de TypeScript, lint e build. A preparação de `review curation-storage A --gates-only` passou nos seis gates e em 546 testes da aplicação, incluindo 36 E2E sem falhas ou casos flaky. Nenhum modelo ou nova reserva foi iniciado. [Revisão final, falhas anteriores e comandos atuais](../../evaluations/4-curadoria/INTERVENCAO-MANUAL-STORAGE-A-2.md).

121 testes do harness e as verificações de TypeScript, lint e build passaram. Na checagem offline da etapa real, A permaneceu bloqueado aguardando aprovação dos testes, com os comandos corretos para continuar. Não houve nova inferência ou reserva, alteração no feedback, aumento do teto ou modificação da worktree A.
