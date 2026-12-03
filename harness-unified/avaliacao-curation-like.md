# Avaliação humana — Curtir e salvar a conclusão

<!-- orchestrator:curation-like-triage:start -->
<!-- harness:commands:start -->
**Errata de ambiente (INC-4-022):** suas respostas abaixo são preservadas como observações do preview antigo. A estava conectada ao backend de B. No reteste isolado, A e B salvaram e restauraram a curtida. Não atribuir a falha antiga de salvar ao modelo A. O aceite B permanece preservado. [Evidências](../evaluations/4-curadoria/INCIDENTE-PREVIEW-COMPARTILHADO.md).

## Estado atual — B avaliado e elegível para aceite

B, commit ab9302f75b922c14450c9adcf0f5a8d8625d78a0, passou nos gates e nos dois julgamentos após a correção manual documentada. Nas respostas abaixo, o humano confirmou que B salva e permanece curtido após recarregar, enquanto A falha ao salvar. A escolha registrada é B.

O próximo passo é `yarn harness accept curation-like B`. O aceite integra e faz commit da aplicação, sem modelos nem nova reserva. Não executar resume/revise para aplicar este feedback: não há correção pendente relatada em B. O direcionamento técnico anterior permanece abaixo como histórico, não como uma nova solicitação de implementação.

<!-- harness:commands:end -->

## Direcionamento técnico para uma revisão explícita de B

Priorizar B: já grava evidenceJson/template e likeInsight aguarda transação e waitForPendingWrites. Não tratar sucesso antecipado, falta de consulta ao snapshot existente, proibição de estados/erros curtos ou necessidade de reabilitar o botão após sucesso como defeitos comprovados; a triagem mostra as evidências contrárias.

- Alinhar a unidade/limites de detalhe entre cliente e regras. Testar o mesmo payload abaixo/no/acima, incluindo Unicode fora do BMP, por validação cliente e escrita direta no emulador. Manter payload máximo e limite de expressões; a validação por count não deve ser revertida sem demonstrar violação.
- Exigir evidência estruturada e template válidos nas novas curtidas e eliminar o caminho de nova gravação sem ambos. Manter leitura de documentos legados e snapshots imutáveis; conferir identidade/referências e limites sem abrir permissões.
- Fortalecer E2E para identificar o mesmo par feedback/snapshot por UID, hipótese e versão após recarga e repetição. Preservar testes reais de concorrência, escrita negada, ausência de órfãos, nova tentativa e false/zero. Não pedir repetição ativa após sucesso: manter bloqueio do botão e verificar ausência de duplicatas.
- Diferenciar o nome acessível da ação usando o título/identidade já existente do cartão; preservar alvo de 44px e aria-pressed/aria-busy. Estados e erros objetivos/curtos são permitidos; não criar texto explicativo.
- Preservar confirmação do servidor antes do sucesso. Não mudar a arquitetura só por uma crítica que ignorou o await já existente. Se alterar a reconciliação do listener, provar reconhecimento de metadados e troca de sessão.

Preservar assertions. Qualquer alteração intencional detectada em testes depende do fluxo de aprovação da revisão exata. Não integrar A/B nem aumentar orçamento.

<!-- harness:commands:start -->
Próximo passo do humano: sair do menu antigo com 0 e, para somente conferir o custo desta revisão delimitada, executar `yarn harness revise curation-like B --check`. Não executar o revise pago antes de decidir sobre a reserva apresentada. A análise técnica já foi preparada pelo agente; preencher as perguntas visuais não é necessário agora.
<!-- harness:commands:end -->
<!-- orchestrator:curation-like-triage:end -->


<!-- harness:commands:start -->
## Comandos para preparar a avaliação

Execute na pasta harness-unified. Estes comandos são locais e não chamam modelos.

Terminal 1 — conferir e abrir os candidatos:

```bash
nvm use
yarn harness validate
yarn harness preview curation-like
```

Abra B em http://127.0.0.1:3123 e A em http://127.0.0.1:3124. Conclua “Começar agora” e o tutorial em cada versão.

Terminal 2 — carregar ou atualizar o histórico fictício para os usuários locais:

```bash
nvm use
yarn harness demo-seed --all-local-users
```



Compare os resultados, preencha as respostas abaixo e use os comandos de continuação no final.
<!-- harness:commands:end -->

Candidatos preservados em /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified/.harness/runs/4-curadoria/tasks/curation-like. Use os caminhos cwd em comparison.json para testar cada versão.

1. Qual versão permite curtir com menos dificuldade no celular e no teclado?

Resposta (A/B/empate/nenhuma/não avaliado):

empate


2. Qual salva e recupera o snapshot correto após recarregar?

Resposta (A/B/empate/nenhuma/não avaliado):

B funciona.
A dá "Não foi possível salvar a conclusão. Tente novamente."

3. Qual evita melhor duplicação ao repetir o clique?

Resposta (A/B/empate/nenhuma/não avaliado):

empate


4. Qual trata melhor gravação pendente, falha e nova tentativa?

Resposta (A/B/empate/nenhuma/não avaliado):

B. A nEm salvou.

5. Qual escolheria e o que ainda precisa de correção?

Resposta (A/B/empate/nenhuma/não avaliado):

B. A nem salvou.


Após testar, use yarn harness accept curation-like A (ou B).
<!-- harness:commands:start -->
## Comandos para CONTINUAR após responder

As respostas atuais escolhem B e relatam o erro de gravação em A. B está elegível. Não há necessidade de revisão paga nem de aumentar orçamento para o aceite.

Encerre o preview com Ctrl+C no terminal em que ele está rodando. Depois execute:

```bash
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness accept curation-like B
```

accept integra B e faz commit da aplicação. Não corrige A, não chama modelos e não cria reserva. Não executar resume ou revise neste ponto.

Para consultar o estado após integrar:

```bash
yarn harness status
yarn harness costs
```

O piloto autorizado contém curation-storage e curation-like. Após aceitar B, as duas tarefas do piloto estarão aceitas; as outras seis tarefas da etapa continuam pendentes e sua continuação deve ser planejada/autorizada antes de iniciar novas chamadas.

Se identificar um problema também em B, registre-o explicitamente antes de aceitar; outra revisão deve ter escopo técnico e orçamento conferidos antes da execução.
<!-- harness:commands:end -->
