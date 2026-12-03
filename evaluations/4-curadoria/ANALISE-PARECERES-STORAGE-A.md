# Análise dos pareceres — curation-storage A

Revisão examinada: `8273bc29b0b6c8b9b03ff4877a47fa93cd4607f2`. Os seis gates foram aprovados novamente pelo operador às 13:52 de 28/11/2026. Nenhuma linha da aplicação ou dos testes aprovados foi alterada nesta análise, e nenhum modelo do harness foi chamado.

Há um defeito real confirmado nos validadores de documentos lidos. Várias críticas restantes confundem resultados antigos com os atuais, fazem afirmações técnicas incorretas ou representam melhorias de cobertura, sem demonstrar uma falha funcional.

| Achado | Conclusão | Evidência e ação |
|---|---|---|
| Guards de leitura aceitam hipótese/versão inválidas | **Defeito confirmado** | `isInsightFeedbackDocument` e `isSavedInsightDocument` aceitam `random-key` e `bad/path`; a validação de entrada e as regras são mais restritas. Reutilizar o contrato de identidade nos guards e acrescentar regressões. |
| Haiku afirma que seis testes de regras continuam falhando | **Contradiz a evidência atual** | A requisição salva contém `gatesPassed=true` e o gate test com code=0, mas termina com feedback histórico afirmando que os gates “atuais” falham. O parecer seguiu o trecho antigo. Separar histórico de fatos atuais no próximo pacote. |
| Snapshot máximo + feedback excederiam 1.000 expressões | **Não reproduzido** | Prova isolada executou duas curtidas concorrentes pelo repositório real, com 32 referências, 16 detalhes e textos nos limites máximos. Foi gravado um único par snapshot/feedback, sem estouro. |
| Promise.all em leituras de transação seria proibido | **Afirmação técnica incorreta** | As leituras acontecem antes das escritas. O SDK instalado bloqueia leitura após uma escrita, não leituras paralelas. O repositório real executou o cenário concorrente com sucesso. |
| matches sem ^ e $ aceitaria substrings | **Afirmação técnica incorreta** | A API das regras compara a string inteira. O emulador rejeitou `xdayPortraitx` em um snapshot de resto válido. |
| IDs de testes teriam prefixo fb/si duplicado | **Não corresponde ao código** | Cliente e fixtures aplicam fb/si uma vez sobre hipótese + # + versão. A versão conter a hipótese não é duplicação do prefixo. |
| Não há teste de exclusão da conta com snapshots | **Não corresponde aos testes atuais** | `functions/test/emulator/account-deletion.test.mjs` cria e verifica a remoção de savedInsights e insightFeedback. O conteúdo sintético basta para o comportamento de exclusão recursiva. |
| Não há teste de falha de waitForPendingWrites | **Não corresponde aos testes atuais** | `repository.spec.ts` já configura essa rejeição e exige erro em likeInsight. |
| Não há prova de zero/null/detalhe vazio pela gravação real | **Cenário agora verificado** | Diagnóstico persistiu e releu sampleSize=0, sigil=null e detail=[] pelo repositório real. Promover o cenário a regressão permanente. |
| Callback tardio após unsubscribe | **Lacuna de cobertura válida** | A proteção active existe, mas não há teste explícito que dispare o callback enfileirado após cancelar a inscrição. Acrescentar a regressão. |
| Alterar/excluir registros e indicadores após salvar | **Melhoria de cobertura** | O teste real preserva o snapshot após nova tentativa com headline/sample diferentes. Uma sequência com mutações reais nos documentos de origem deixa a evidência mais direta. Não foi reproduzida reescrita do snapshot. |
| Retry forçado de transação sob contenção | **Melhoria de cobertura** | Há curtidas concorrentes reais e idempotentes. Contar retries sob uma barreira determinística seria uma prova adicional; não justifica declarar Promise.all inválido. |
| Alterações de assertions sem prova de legitimidade | **Revisão manual já documentada** | A intervenção registra os motivos, hashes, validação e a autorização do operador para a revisão exata. Não há helper bfb nos testes atuais. Preservar esse histórico no pacote do julgador. |

A semântica de correspondência integral está documentada em [String.matches](https://firebase.google.com/docs/reference/rules/rules.String#matches). A exigência de ler antes de escrever e a repetição automática sob concorrência estão descritas em [Transações do Firestore](https://firebase.google.com/docs/firestore/manage-data/transactions).

## Prova local adicional

O diagnóstico usou o código real do repositório, empacotado em arquivo temporário com substituição apenas do módulo que fornece o db. Ele apontou para o projeto fictício `demo-pulsar-review-a`, na porta 18123, separado dos emuladores do operador. Não foi uma reimplementação de likeInsight nem uma alteração do candidato.

O emulador confirmou a gravação máxima concorrente, a rejeição do tipo com substring e a preservação de zero/null/lista vazia. Os guards aceitaram os dois documentos inválidos, confirmando o defeito de leitura. O processo terminou com código 0 em aproximadamente nove segundos; a negação de permissão no log pertence ao caso inválido esperado.

[Resultados](diagnostico-pareceres-A/results.json) · [Código do diagnóstico](diagnostico-pareceres-A/probe.mjs) · [Log](diagnostico-pareceres-A/run.log) · [Classificação estruturada de cada achado](analise-pareceres-curation-storage-A.json).

## Plano proposto para a próxima correção

Atualização posterior: o bloco abaixo foi implementado na [segunda intervenção manual](INTERVENCAO-MANUAL-STORAGE-A-2.md). O plano e o diagnóstico originais permanecem registrados nesta seção; o comando de continuação passa a ser `yarn harness review curation-storage A`, após a preparação local. Não foi chamado outro implementador.

1. Alinhar os guards de leitura com a validação de identidade já existente e acrescentar testes de documentos inválidos.
2. Tornar permanentes os casos de snapshot máximo atômico, zero/null/lista vazia e callbacks tardios; preservar as assertions de segurança existentes.
3. Separar o feedback antigo dos fatos atuais do julgamento, identificando data/revisão de origem e os gates da revisão examinada. Não sobrescrever os prompts ou pareceres antigos.
4. Criar uma continuação explicitamente manual que execute gates e julgadores sobre a correção local, sem chamar outro implementador GLM. Esse modo ainda não foi implementado; não presumir que revise comum pule uma implementação de um pedido novo.
5. Ao terminar esse bloco, verificar localmente e só então reavaliar A. Os achados e resultados originais permanecem no benchmark; não aprovar automaticamente nem apagar os pareceres incorretos.

Não é útil repetir resume, revise com o mesmo feedback ou os mesmos gates antes dessas mudanças. O próximo trabalho é a correção local delimitada acima, seguida da reavaliação com contexto atualizado. Não foi iniciado outro run produtivo nesta análise.
