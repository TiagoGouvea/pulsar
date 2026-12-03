# Intervenção manual — curation-storage A

Continuação atual: [segunda intervenção manual e reavaliação sem implementador](INTERVENCAO-MANUAL-STORAGE-A-2.md). Os comandos abaixo registram o fluxo da primeira intervenção; para continuar agora, use o registro mais recente.

Em 28/11/2026, o operador autorizou “Correção local documentada”. A revisão manual é `8273bc29b0b6c8b9b03ff4877a47fa93cd4607f2`, salva somente na worktree A. O candidato B permanece em `b969b5baf7418d435ae9e31b9a04bb51cd6d7a33`, sem alterações.

A implementação original do GLM e suas falhas continuam no histórico. A última revisão paga (`b9281bb3-51e6-4380-bb47-05474fd4d2cf`) atingiu US$ 0,2507391173 estimados e acrescentou um teste de diagnóstico, sem corrigir a aplicação. Esta entrega passa a ser **A com intervenção manual**: uma eventual aprovação posterior não representa sucesso autônomo do GLM. Nenhuma chamada adicional do harness a modelos foi feita nesta intervenção.

## Correções

- IDs do cliente e das regras foram alinhados: `fb<hypothesisKey>#<evidenceVersion>` e `si<hypothesisKey>#<evidenceVersion>`. Ambos incluem hipótese e versão; as chaves reconhecidas não contêm o separador.
- Snapshots gerados e lidos pelo cliente agora incluem `indicatorIds`, exigido nas regras. A amostra também respeita o limite do servidor.
- Curtir grava feedback e snapshot em uma transação. Repetições e curtidas concorrentes preservam o primeiro snapshot e o timestamp original; alternar a reação não regrava o histórico.
- Cancelar subscriptions impede callbacks tardios após a troca de sessão.
- As regras continuam verificando proprietário, bloqueio de exclusão, campos permitidos, tipos, limites, identidade e imutabilidade. Foram removidas verificações redundantes, sem aumentar os limites aceitos.
- Referências usam join/split com comparação ao original e regex limitada: coerções de tipos e barras não passam. Os detalhes recebem padding apenas durante a validação para evitar uma condição de tamanho em cada posição; o documento persistido permanece intacto. O maior payload permitido passa no limite de 1.000 expressões.
- O antigo caso positivo de texto acentuado montava uma versão com 259 caracteres, acima do limite de 256. Foi substituído por uma entrada válida no limite; a rejeição acima do limite foi preservada.
- O teste temporário `probe.spec.ts`, que capturava falhas sem assertions, foi removido. Um teste de integração passou a usar o repositório real e o SDK contra as regras do emulador.

Os limites textuais seguem unidades UTF-16, como `size()` do emulador; referências seguem os pontos de código Unicode da regex nativa. Há cobertura para texto acentuado, caracteres suplementares, referências inválidas e todos os limites máximos simultâneos.

## Validação local

| Verificação | Resultado |
|---|---:|
| TypeScript e lint | Aprovados |
| Testes unitários | 286 aprovados |
| Functions | 15 aprovados |
| Regras e integração do repositório | 182 aprovados |
| Exclusão de conta nos emuladores | 7 aprovados |
| Build | Aprovado |
| Playwright: Mobile Chrome e Mobile Safari | 36 aprovados |
| **Total de testes** | **526 aprovados** |

O fluxo verificado inclui escrita real pelo repositório, leitura dos dados gravados, curtidas concorrentes, preservação de snapshot, troca de reação, rejeição de outro UID e ausência de gravação parcial. Os testes de navegador existentes validam regressões; esta tarefa ainda não acrescenta os botões de curadoria à interface.

## Estado e custos

A correção está salva e foi publicada no estado do candidato. O operador já aprovou as alterações intencionais em `model.spec.ts`, `repository.spec.ts` e `firestore.rules.spec.ts`; os seis gates do harness passaram, incluindo o contrato antecipado. As expectativas de IDs/payloads e o mock de transações foram ajustados; as verificações negativas de segurança permanecem.

Não houve aceite nem integração na aplicação principal. A etapa continua com **0/8 tarefas aceitas**. O DeepSeek já respondeu: seus 10 achados foram preservados após recuperar offline dois campos colocados no nível errado do JSON. Há 2 major e 1 blocker, que impedem aprovação. O Haiku também concluiu e reprovou a revisão. Os achados precisam ser conferidos antes de definir outra correção; ainda não há candidato elegível.

O teto continua em **US$ 5**. Há US$ 4,05 em reservas pendentes e US$ 0,95 disponíveis para reservar; isso não representa cobrança conciliada. Este pedido já terminou e não tem novas chamadas pendentes. Outra correção exige novo direcionamento na avaliação e sua própria consulta de custo com --check. Repetir somente as verificações locais não cria reserva nem chama modelos.

Proveniência, hashes antes/depois, contagens e separação do benchmark estão em [manual-intervention-storage-A.json](manual-intervention-storage-A.json). O evento `candidate.manual_intervention` também identifica esta revisão nos logs da etapa. O reparo de formato do DeepSeek foi registrado em `judge.response_format_repaired`, sem nova inferência.

## Próximo passo

Primeiro, conferir os achados dos julgadores e definir quais correções são procedentes. Este resultado ainda não está liberado para avaliação manual da funcionalidade ou aceite. Repetir o comando com o mesmo feedback não implementa outra melhoria.

Para consultar o resultado salvo, sem chamar modelos:

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness revise curation-storage A --recover-only
```

Para repetir somente os testes automáticos de A, encerre previews que estejam usando os emuladores e execute:

```sh
yarn harness revise curation-storage A --gates-only
```

Esse comando efetivamente repete os gates mesmo com a revisão concluída. Os julgamentos ficam preservados; passar novamente nos testes não remove sua reprovação.

Depois de analisar os achados e decidir outra correção, atualize o direcionamento em `avaliacao-curation-storage.md` e confira o novo pedido sem inferência:

```sh
yarn harness revise curation-storage A --check
```

Somente após conferir o novo pedido e seu custo, executar `yarn harness revise curation-storage A` inicia a revisão solicitada. Não usar resume neste fluxo.

Depois da aprovação dos dois julgadores e da sua avaliação, o comando de integração será:

```sh
yarn harness accept curation-storage A
```

Execute `accept` somente após a reavaliação terminar e confirmar a elegibilidade de A. Depois do aceite, a próxima tarefa autorizada no piloto é `curation-like`:

```sh
yarn harness run curation-like --check
yarn harness run curation-like
```
