# Segunda intervenção manual — curation-storage A

Situação atual: **A aprovado pelos dois julgadores e recomendado para aceite**. O próximo comando é `yarn harness accept curation-storage A`, sem modelos. [Parecer técnico final](PARECER-FINAL-STORAGE-A.md). As seções de preparação abaixo registram o trabalho anterior aos julgamentos; não repetir review agora.

Data: 28/11/2026. Autoria: agente orquestrador, como correção local documentada autorizada pelo operador. Esta entrega não é um sucesso autônomo do GLM.

Commit anterior: `8273bc29b0b6c8b9b03ff4877a47fa93cd4607f2`. Commits desta correção: `d8a96ec7544f5f210cbc5a2b17febcacff1bbea9` e `9deca11a47d3daf5305d9e8e0b85eac67ef8deb8` (revisão final). B permanece em `b969b5baf7418d435ae9e31b9a04bb51cd6d7a33`.

## Correção e evidências

Os validadores de documentos lidos agora compartilham o contrato de identidade das entradas. Hipóteses desconhecidas e versões inválidas são rejeitadas em feedbacks e snapshots. O período do snapshot também rejeita campos adicionais, conforme as regras existentes.

Foram acrescentadas 17 regressões unitárias do contrato de curadoria: formatos válidos, identidades inválidas, período com campo extra e callbacks de dados/erros após cancelar uma inscrição. Duas integrações permanentes usam o repositório real: maior snapshot permitido mais feedback na mesma transação, com duas curtidas concorrentes; e persistência de zero/null/detalhe vazio. As regras, a implementação da transação e os três arquivos de assertions já aprovados não foram alterados nesta intervenção.

O diagnóstico e a classificação dos pareceres estão em [ANALISE-PARECERES-STORAGE-A.md](ANALISE-PARECERES-STORAGE-A.md). Os pareceres antigos continuam preservados, inclusive os achados contrariados por evidência local. A correção não implica aceite ou aprovação dos julgadores.

## Corrida de sessão encontrada no E2E

A primeira execução teve 34/36 aprovações; a repetição em CI manteve as mesmas duas falhas, inclusive nas retentativas. O print mostrou o erro de sessão ainda em preparação na criação de indicadores. Não era apenas lentidão dos testes: o botão permitia enviar antes de existir UID e o formulário não repetia a gravação após a sessão ficar pronta.

O envio agora fica desabilitado até haver sessão. Os campos preenchidos são preservados, e foi acrescentada uma regressão unitária de bloqueio/liberação. Nenhum texto ou assertion existente foi alterado. As duas execuções anteriores estão preservadas em `validacao-manual-A-2/`. A validação final usa o novo commit.

## Continuação sem outro implementador

O novo comando `review` aceita um commit manual limpo e um direcionamento separado em `harness-unified/revisao-manual-curation-storage-A.md`. O pedido vincula o hash desse texto ao commit completo; o formulário humano antigo fica intacto. A preparação local roda gates sem abrir uma revisão paga. A execução produtiva chama somente os julgadores e mantém B preservado.

Novos prompts separam os fatos atuais dos gates do feedback histórico. Pedidos já iniciados preservam seu contexto e suas respostas pagas. O controlador não transforma code=0 em aprovação funcional nem remove achados antigos.

👤 Depois da preparação local aprovada, execute:

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness review curation-storage A --check
yarn harness review curation-storage A
```

A consulta confirmou reserva de até **US$ 0,50**, disponível **US$ 0,95** e adicional necessário **US$ 0**. O teto continua **US$ 5**. A reserva não é previsão de cobrança. Os julgadores serão DeepSeek e Haiku; nenhum implementador será chamado. Se interromper, repita o mesmo `review` com texto e commit intactos. Não usar `resume` ou um novo `revise` para esta correção manual.

🤖 Se os julgadores reprovarem, cabe ao agente analisar os novos achados e definir a próxima correção. A avaliação humana da funcionalidade e o aceite ficam para depois da elegibilidade.

O registro auditável desta intervenção é [manual-intervention-storage-A-2.json](manual-intervention-storage-A-2.json), com hashes, validação e contagens de chamadas/reservas.

## Validação final

Os seis gates passaram na revisão final: contrato real do repositório, TypeScript, lint, suíte, build e E2E. A aplicação passou em 546 testes: 304 unitários, 15 de funções, 184 de regras/integração, 7 de exclusão e 36 E2E. O E2E não teve casos flaky ou falhos. O contrato antecipado está incluído nos 184 testes, sem contagem duplicada. O harness passou em 129 testes, TypeScript, lint e build.

A validação usou CI=1 (um worker Playwright); não houve retentativa de caso falho no resultado final. O pacote local para os julgadores possui 237.627 caracteres de fontes, abaixo do limite de 400 mil.

Chamadas produtivas permaneceram em 14 e reservas em 24, sem inferência ou reserva adicional. O formulário humano, a comparação anterior, os resultados brutos dos julgadores e os hashes dos três testes já aprovados foram conferidos e permanecem intactos. B não mudou. A revisão está preparada para o operador autorizar somente DeepSeek e Haiku. Ainda não há aceite ou tarefa concluída.
