# Avaliação humana — Motor estatístico determinístico

<!-- harness:commands:start -->
## Comandos para preparar a avaliação

Execute na pasta harness-unified. Estes comandos são locais e não chamam modelos.

Terminal 1 — conferir e abrir os candidatos:

```bash
nvm use
yarn harness validate
yarn harness preview statistics
```

Abra B em http://127.0.0.1:3123 e A em http://127.0.0.1:3124. Conclua “Começar agora” e o tutorial em cada versão.

Terminal 2 — carregar ou atualizar o histórico fictício para os usuários locais:

```bash
nvm use
yarn harness demo-seed --all-local-users
```

Opcional, em outro terminal com preview ativo: `yarn harness preview-diagnostic statistics` abre A com a integração manual em http://127.0.0.1:3125. Conclua seu tutorial e repita o seed para carregar esse novo usuário. Essa cópia não é a entrega original de A.

Compare os resultados, preencha as respostas abaixo e use os comandos de continuação no final.
<!-- harness:commands:end -->

Candidatos preservados em /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified/.harness/runs/3-insights/tasks/statistics. Use os caminhos cwd em comparison.json para testar cada versão.

1. Qual versão facilita concluir o fluxo?

Resposta (A/B/empate/nenhuma/não avaliado): 
 B

2. Qual apresenta o resultado mais correto?

Resposta (A/B/empate/nenhuma/não avaliado):
B
3. Qual explica melhor os números?

Resposta (A/B/empate/nenhuma/não avaliado):
 B

4. Qual trata melhor poucos dados e erros?

Resposta (A/B/empate/nenhuma/não avaliado):
B

5. Qual escolheria e o que corrigiria?

Resposta (A/B/empate/nenhuma/não avaliado):
Escolheria usar o B porque é mais visual que o A que ficou feio. Não corrigir mais nada.

Avaliação concluída: B escolhido, sem novas correções. Execute o comando de aceite indicado no final do documento.

## Observações humanas registradas


<!-- harness:commands:start -->
## Comandos para CONTINUAR após responder

### Situação atual — 25/11/2026

Tiago escolheu B em todas as respostas e pediu para não corrigir mais nada. B passou nos gates e nos dois julgamentos. Há três ressalvas minor registradas pelo DeepSeek; não serão corrigidas nesta revisão, conforme sua decisão. O próximo passo é integrar a revisão aprovada de B. Nenhuma integração foi feita pelo assistente.

**Execute na pasta harness-unified:**

```bash
nvm use
yarn harness accept statistics B
```

O aceite integra e faz commit da aplicação. Não chama modelos e não aplica novas melhorias. Não rode revise, approve-tests, recover-only ou resume para esta avaliação concluída.

### Próxima tarefa

Depois do aceite, a próxima tarefa é dashboard. O comando para iniciá-la é `yarn harness run`, mas **aguarde a revisão do orçamento antes de executá-lo**: o teto está em US$ 16,00, com US$ 15,65 em reservas incertas e US$ 0,35 disponíveis, insuficientes para os implementadores e julgadores da próxima tarefa. Reservas não representam cobrança conciliada. Nenhum aumento foi autorizado ou aplicado aqui.

### Outros comandos disponíveis

| Comando | Uso |
| --- | --- |
| `yarn harness status` | Consultar o estado. |
| `yarn harness costs` | Consultar o orçamento registrado. |
| `yarn harness validate` | Conferir configuração e fontes, sem modelos. |
| `yarn harness preview statistics` | Abrir B (3123), A original (3124) e emuladores. |
| `yarn harness preview-diagnostic statistics` | Abrir A com integração manual em 3125; exige preview ativo. |
| `yarn harness demo-seed --all-local-users` | Carregar o mesmo histórico fictício nas sessões locais após o tutorial. |
| `yarn harness revise statistics B --check` | Estimar uma nova revisão explícita; desnecessária para aceitar. |
| `yarn harness revise statistics B` | Solicitar outra melhoria paga; não executar para a decisão atual. |
| `yarn harness revise statistics B --recover-only` | Recuperar respostas salvas sem modelos; recuperação já concluída. |
| `yarn harness approve-tests statistics B <revisão Git completa>` | Aprovar alterações exatas de testes após revisão; aprovação atual já concluída. |
| `yarn harness resume statistics` | Retomar execução original; tarefa pronta para aceite, portanto desnecessário. |
| `yarn harness help` | Listar comandos. |
| `yarn harness simulate` | Simular o protocolo sem implementar. |
| `yarn harness import <state.json>` | Importar histórico de preparação. |

Os blocos operacionais não são enviados como feedback ao modelo. Histórico das correções e recuperações permanece em PROBLEMAS.md, problems.json e nos artefatos da execução.
<!-- harness:commands:end -->
