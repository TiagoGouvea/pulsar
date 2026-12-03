# Blocos financeiros e continuidade

Implementado em 29/11/2026 após o INC-4-018. Nenhum teto é elevado automaticamente e a operação produtiva continua iniciada pelo operador.

## Uma proposta para o bloco restante

O controlador calcula implementações ainda não iniciadas, julgamentos ainda sem resposta paga salva, correções automáticas restantes por candidato e uma rodada dos dois julgadores após cada correção possível. O cálculo é conservador: duas correções por candidato continuam sendo o máximo, mesmo após resume. Rodadas dispensadas não gastam nem criam reservas.

Exemplo: com A esgotado e uma correção restante para B, após julgamentos reprovados já salvos, o essencial é US$ 0,25 + US$ 0,10 + US$ 0,20 = US$ 0,55. A proposta pode incluir US$ 0,10 de margem auxiliar opcional. Se os US$ 0,55 essenciais já estiverem disponíveis, a falta da margem não bloqueia a execução. O valor não é previsão de cobrança nem uma reserva contada duas vezes: `budget.work_block` registra a verba necessária, enquanto `budget.reserved` continua sendo registrado somente por chamada realmente iniciada.

Antes da primeira chamada e de cada correção, o bloco é conferido. Uma correção sem verba para seus julgamentos não consome uma rodada. Recuperação e validação local de código parcial continuam possíveis antes de qualquer chamada paga. A implementação original não é cobrada novamente quando o código parcial já pode ser validado.

O valor protegido é repassado a todos os atores. Reflexões e recuperação de resumo só usam saldo que não comprometa o restante obrigatório. Essa proteção diminui conforme o trabalho termina ou deixa de ser necessário. A margem é compartilhada pelo bloco; não é exigida novamente a cada chamada.

## Limites individuais e decisões

Na execução automática, atingir custo/tempo encerra o turno atual, preserva o limite e valida o parcial. Se os gates passam, seguem os julgamentos. Se falham, o controlador pode usar apenas as correções ainda disponíveis e financiadas. Duas correções esgotadas, falta de progresso, alterações protegidas de testes, indisponibilidade do provedor e problemas externos continuam sendo bloqueios legítimos. Não há terceira correção implícita.

`revise`/`review` continuam explícitos, sem ciclo de correções automáticas. O modo não interativo não autoriza valores, testes ou novas rodadas por conta própria.

Se o implementador de uma revisão humana atinge o limite individual, o parcial é validado antes da decisão. Gates reprovados são o bloqueio principal; não se oferece aumento do limite do ator quando a mesma implementação não será repetida. Gates aprovados permitem seguir somente para os julgamentos pendentes, dentro do orçamento existente. O limite, a falha e os custos originais permanecem registrados em `human_revision.limit_salvaged`.

Uma correção local autorizada pode substituir uma revisão por modelo interrompida do mesmo candidato. Salve o commit e o relatório `revisao-manual-<tarefa>-<candidato>.md`, aprove alterações protegidas de testes se necessário e valide com `review <tarefa> <candidato> --gates-only`. Somente após aprovação local, `human_revision.superseded` vincula a revisão anterior ao novo pedido manual, preservando seu resultado e sem marcá-la como concluída com sucesso. `review --check` mostra a reserva dos julgadores; `review` chama somente os julgadores. A tentativa antiga de `revise` é bloqueada para evitar repetição ou atribuição incorreta da intervenção.


## Parecer individual e preferência comparativa

`candidate-judgments` guarda os achados por candidato, vinculados à tarefa/critérios, pacote de código e revisão, gates/contratos, aprovações de testes, modelo/provedor e raciocínio. Logs transitórios de gates aprovados não alteram a identidade do código. Um modelo não pode apagar ou alterar os achados congelados de um candidato que não mudou.

Quando só B muda, os dois julgadores recebem o código de B e os pareceres congelados de A. Cada um atualiza sua preferência comparativa; a preferência da comparação antiga não é reaproveitada. Se todas as avaliações individuais já estiverem em cache, mas aquela combinação nunca foi comparada, o pedido é somente de comparação entre os pareceres, sem reanálise do código. Os dois julgadores e os gates continuam obrigatórios.

Pareceres conjuntos antigos podem fornecer um parecer individual somente quando há vínculo comprovado ao mesmo modelo/raciocínio, tarefa, pacote de evidência, aprovação de testes e política de contratos vigente naquela chamada. A origem `legacy-joint-verdict-exact-evidence` é registrada. Sem prova suficiente, uma nova análise é necessária. Respostas já pagas da comparação atual mantêm o prompt original para permitir recuperação sem pagar novamente.

## Conciliação de cobranças

```sh
# Somente identificar o que pode ser conciliado, sem rede:
yarn harness reconcile --check

# Consultar comprovantes e conciliar; não inicia modelos:
yarn harness reconcile

# Conferir o bloco após a conciliação, sem modelos:
yarn harness resume curation-like --check
```

A retomada produtiva consulta comprovantes antes de pedir aumento e após chamadas concluídas. Consultas têm limite de quantidade/tempo, cache e não usam tokens de inferência. Uma falha de consulta mantém a reserva incerta. Os tempos dessas consultas entram em `yarn harness timings`.

OpenRouter: usar [GET generation](https://openrouter.ai/docs/api/api-reference/generations/get-generation), conferir o ID e `total_cost`, excluir BYOK e exigir cobertura de todas as respostas da reserva, conclusão da sessão e rastreio HTTP completo sem retentativas de custo desconhecido. Reflexões e recuperações são conciliadas separadamente. Somente então a diferença da reserva é liberada. Comprovantes ficam em `billing/openrouter` e os eventos são `provider.charge_verified` e `budget.settled`. Credenciais e cabeçalhos completos não são gravados. Quando disponível, o identificador de geração é capturado separadamente do ID nativo da mensagem.

OpenAI direta: a chave do projeto e o custo calculado por tokens não comprovam o valor faturado individualmente. A [API administrativa de custos](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/costs) exige chave administrativa e entrega custos agregados; não são distribuídos automaticamente entre chamadas. Sem um comprovante aplicável, essas reservas continuam incertas. Logs antigos sem rastreio suficiente ou com IDs nativos sem vínculo de geração também permanecem incertos.

Os modos `--check`, `--gates-only` e `--recover-only` não fazem consultas financeiras externas. A conciliação não eleva o teto, não apaga custos e não reclassifica estimativas do SDK como fatura.
