# Avaliação humana — Persistência e segurança da curadoria

<!-- harness:commands:start -->
## Comandos para preparar a avaliação

Execute na pasta harness-unified. Estes comandos são locais e não chamam modelos.

Terminal 1 — conferir e abrir os candidatos:

```bash
nvm use
yarn harness validate
yarn harness preview curation-storage
```

Abra B em http://127.0.0.1:3123 e A em http://127.0.0.1:3124. Conclua “Começar agora” e o tutorial em cada versão.

Terminal 2 — carregar ou atualizar o histórico fictício para os usuários locais:

```bash
nvm use
yarn harness demo-seed --all-local-users
```



Compare os resultados, preencha as respostas abaixo e use os comandos de continuação no final.
<!-- harness:commands:end -->

Candidatos preservados em /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified/.harness/runs/4-curadoria/tasks/curation-storage. Use os caminhos cwd em comparison.json para testar cada versão.

1. Qual candidato apresentou os testes de Security Rules mais completos e corretos?

Resposta (A/B/empate/nenhuma/não avaliado):


2. Qual demonstrou melhor isolamento entre usuários e troca de sessão?

Resposta (A/B/empate/nenhuma/não avaliado):


3. Qual preservou melhor os dados históricos e a idempotência do armazenamento?

Resposta (A/B/empate/nenhuma/não avaliado):


4. Qual tratou melhor documentos inválidos e falhas de persistência?

Resposta (A/B/empate/nenhuma/não avaliado):


5. Qual escolheria após revisar o código e as evidências? Há intervenção manual ou pendência?

Resposta (A/B/empate/nenhuma/não avaliado):


Após testar, use yarn harness accept curation-storage A (ou B).

## Feedback técnico para revisão explícita de A

Preparado pelo controlador a partir dos erros enviados pelo operador em 28/11 às 11:54; não representa uma preferência humana respondida no questionário. Corrigir somente A/GLM existente, sem recomeçar o recurso e sem alterar B.

- Os gates atuais de A falham em seis casos de `tests/rules/firestore.rules.spec.ts`. O snapshot válido de associação/imutabilidade/exclusão de conta excede 1.000 expressões nas regras; o caso de limites de caracteres também é negado. Consulte `gates.json` completo e os fixtures exatos antes de mudar o código.
- Reduzir o custo de avaliação das Security Rules e corrigir o contrato dos IDs/validação necessário aos fixtures válidos. Eliminar validações redundantes e escolher limites/estrutura que caibam no orçamento de expressões; não trocar a negação por permissões amplas.
- Manter isolamento por UID, bloqueio durante exclusão da conta, identidade da hipótese/versão, serverTimestamp, imutabilidade de snapshots e rejeição de payload inválido. Não remover campos históricos exigidos para reduzir o teste artificialmente.
- Conferir a mesma política de tamanho em cliente e regras com ASCII e caracteres multibyte, incluindo os extremos aceitos/rejeitados. Não enfraquecer assertions nem adicionar skip/only. Se um teste existente exigir mudança contratual real, registrar como pendência para aprovação humana.
- Executar os testes focados de repositório e os testes reais de regras no emulador ao concluir o bloco. A aprovação depende dos cinco gates e dos dois julgadores; não declarar sucesso sem evidência. Não refazer frontend, gráficos ou textos.

<!-- harness:commands:start -->
## Comandos para CONTINUAR após responder

Os exemplos usam B; substitua por A se escolher esse candidato. Não execute todos os blocos em sequência sem avaliar o resultado.

1. **Conferir se falta orçamento**, sem chamadas pagas:

```bash
yarn harness revise curation-storage B --check
```

Leia a linha **adicional necessário**:

- **US$ 0.00:** o saldo basta; não aumente o teto.
- **Maior que zero:** falta esse valor para reservar a revisão. Só continue se quiser autorizar esse gasto adicional.

Quando faltar saldo, o próprio --check imprime o comando budget add com o valor exato para copiar; nada é aumentado automaticamente.

A reserva planejada inclui implementação e dois julgamentos; não é previsão da cobrança real. Não use valores antigos deste documento para decidir: o comando calcula com os registros atuais.

2. **Aumentar somente se faltar e você autorizar.** Para somar o valor indicado ao teto, use o comando abaixo trocando VALOR pelo adicional necessário, em dólares:

```bash
yarn harness budget add VALOR
```

Exemplo: se faltar US$ 0.20, use `yarn harness budget add 0.20`. Para definir um teto TOTAL, use `yarn harness budget set VALOR`. Depois repita o `--check` do passo 1 e confira se o adicional necessário ficou em zero.

Esses comandos preservam reservas e não adicionam créditos aos provedores. **Se aprovar B como está e só executar accept, não há chamadas a modelos nem necessidade de novo orçamento:** pode pular os passos de revisão e ir ao passo 5.

3. **Aplicar as melhorias.** Encerre preview e preview-diagnostic com Ctrl+C para liberar os emuladores. Com saldo suficiente:

```bash
yarn harness revise curation-storage B
```

O implementador de B recebe suas respostas, faz uma tentativa de melhoria, os cinco gates locais rodam e os dois julgadores reavaliam. Tudo entra no orçamento da etapa 4-curadoria, identificado como revisão humana. Não há loop automático nem integração automática. A comparação anterior fica preservada.

Se algum gate falhar, nenhum julgador é chamado. Alterações intencionais de assertions exigem revisão do diff e aprovação explícita do operador com `yarn harness approve-tests curation-storage B <revisão Git completa>`; essa aprovação é local e restrita aos hashes exatos dos testes.

Se a chamada do julgador concluiu e houve erro ao ler o JSON, use `yarn harness revise curation-storage B --recover-only`: recuperação local de respostas já pagas, sem novas chamadas ou reservas.

Se interromper, repita o mesmo comando com as respostas intactas. O harness valida o parcial e reutiliza julgamentos já concluídos, sem repetir a implementação iniciada. Para outra tentativa após concluir, atualize suas respostas e solicite revise novamente.

4. **Testar o resultado.** Reabra `yarn harness preview curation-storage` e use B na porta 3123. Se necessário, repita o seed em outro terminal, conforme o começo deste documento. Confira se os insights ficaram simples e os detalhes técnicos opcionais.

5. **Somente após sua aprovação**, integre B:

```bash
yarn harness accept curation-storage B
```

accept integra e faz commit da aplicação; não aplica feedback. Revisão incompleta ou candidato inelegível bloqueiam o aceite.

6. **Após o aceite**, para iniciar a próxima tarefa (com orçamento disponível):

```bash
yarn harness run
```

Outros comandos disponíveis:

| Comando | Uso |
| --- | --- |
| `yarn harness status` | Consultar o estado local. |
| `yarn harness costs` | Consultar os valores de orçamento registrados. |
| `yarn harness resume curation-storage` | Retomar a implementação/comparação original; não aplica comentários humanos. Nesta revisão, use revise. |
| `yarn harness help` | Listar comandos. |
| `yarn harness simulate` | Simular o protocolo, sem implementar recursos. |
| `yarn harness import <state.json>` | Importar histórico de preparação; não é necessário para esta avaliação. |

Os comandos operacionais do começo e do fim não são enviados ao modelo como feedback.
<!-- harness:commands:end -->
