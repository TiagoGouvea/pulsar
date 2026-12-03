# Avaliação humana — Deduplicação e evidência material

<!-- harness:commands:start -->
## Comandos para preparar a avaliação

Execute na pasta harness-unified. Estes comandos são locais e não chamam modelos.

Terminal 1 — conferir e abrir os candidatos:

```bash
nvm use
yarn harness validate
yarn harness preview curation-dedup
```

Abra B em http://127.0.0.1:3123 e A em http://127.0.0.1:3124. Conclua “Começar agora” e o tutorial em cada versão.

Terminal 2 — carregar ou atualizar o histórico fictício para os usuários locais:

```bash
nvm use
yarn harness demo-seed --all-local-users
```



Compare os resultados, preencha as respostas abaixo e use os comandos de continuação no final.
<!-- harness:commands:end -->

Candidatos preservados em /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified/.harness/runs/4-curadoria/tasks/curation-dedup. Use os caminhos cwd em comparison.json para testar cada versão.

1. Qual versão atende melhor ao fluxo desta tarefa?

Resposta (A/B/empate/nenhuma/não avaliado):


2. Qual preserva melhor os dados e o histórico após recarga?

Resposta (A/B/empate/nenhuma/não avaliado):


3. Qual respeita melhor privacidade e isolamento entre contas?

Resposta (A/B/empate/nenhuma/não avaliado):


4. Qual trata melhor erros e casos limites?

Resposta (A/B/empate/nenhuma/não avaliado):


5. Qual escolheria e quais pendências ou intervenções manuais observou?

Resposta (A/B/empate/nenhuma/não avaliado): Direcionamento técnico do orquestrador para B (avaliação humana pendente após elegibilidade):
- Em `src/features/curation/legacyFeedback.ts`, corrigir a linha `if (item.action === 'disliked' && (matches || !resolved)) disliked.add(id);`: quando a reconstrução do feedback legado não encontra correspondência (`!resolved`), NÃO suprimir permanentemente a hipótese (`matches` deve ser exigido para suprimir, evitando ocultar indefinidamente versões com evidência material nova).
- Atualizar `docs/evidencia-material.md` para refletir exatamente esse comportamento (sem afirmar que legado não reconstruível mantém a hipótese oculta indefinidamente).
- Adicionar teste em `legacyFeedback.spec.ts` (sem enfraquecer ou remover assertions existentes) cobrindo o reaparecimento após mudança material quando o feedback legado não é reconstruível, e manter cobertura de zero/false/ausência.
- Preservar os 7 ADRs (`APP-001` a `APP-007`) já conformes e os 5 gates verdes.


Após testar, use yarn harness accept curation-dedup A (ou B).
<!-- harness:commands:start -->
## Comandos para CONTINUAR após responder

Os exemplos usam B; substitua por A se escolher esse candidato. Não execute todos os blocos em sequência sem avaliar o resultado.

1. **Conferir se falta orçamento**, sem chamadas pagas:

```bash
yarn harness revise curation-dedup B --check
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
yarn harness revise curation-dedup B
```

O implementador de B recebe suas respostas, faz uma tentativa de melhoria, os cinco gates locais rodam e os dois julgadores reavaliam. Tudo entra no orçamento da etapa 4-curadoria, identificado como revisão humana. Não há loop automático nem integração automática. A comparação anterior fica preservada.

Se algum gate falhar, nenhum julgador é chamado. Alterações intencionais de assertions exigem revisão do diff e aprovação explícita do operador com `yarn harness approve-tests curation-dedup B <revisão Git completa>`; essa aprovação é local e restrita aos hashes exatos dos testes.

Se a chamada do julgador concluiu e houve erro ao ler o JSON, use `yarn harness revise curation-dedup B --recover-only`: recuperação local de respostas já pagas, sem novas chamadas ou reservas.

Se interromper, repita o mesmo comando com as respostas intactas. O harness valida o parcial e reutiliza julgamentos já concluídos, sem repetir a implementação iniciada. Para outra tentativa após concluir, atualize suas respostas e solicite revise novamente.

4. **Testar o resultado.** Reabra `yarn harness preview curation-dedup` e use B na porta 3123. Se necessário, repita o seed em outro terminal, conforme o começo deste documento. Confira se os insights ficaram simples e os detalhes técnicos opcionais.

5. **Somente após sua aprovação**, integre B:

```bash
yarn harness accept curation-dedup B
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
| `yarn harness resume curation-dedup` | Retomar a implementação/comparação original; não aplica comentários humanos. Nesta revisão, use revise. |
| `yarn harness help` | Listar comandos. |
| `yarn harness simulate` | Simular o protocolo, sem implementar recursos. |
| `yarn harness import <state.json>` | Importar histórico de preparação; não é necessário para esta avaliação. |

Os comandos operacionais do começo e do fim não são enviados ao modelo como feedback.
<!-- harness:commands:end -->

<!-- harness:commands:start -->
## Aderência aos ADRs

Consulte [a avaliação por ADR, julgador e candidato](aderencia-adrs-curation-dedup.md). Registre ali suas observações para validar a obediência dos implementadores; os resultados distinguem violações, conformidade, não aplicabilidade e falta de evidência.

Consulta local: yarn harness adr-compliance curation-dedup
<!-- harness:commands:end -->
