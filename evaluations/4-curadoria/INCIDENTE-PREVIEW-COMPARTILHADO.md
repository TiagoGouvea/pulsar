# INC-4-022 — Comparação A/B contaminada pelo backend compartilhado

O preview iniciava os emuladores da worktree B e conectava A/B aos mesmos auth/firestore/functions. Os modelos possuem schemas diferentes: A não envia evidenceJson/headlineTemplate e as regras de B exigem esses campos nas novas gravações. Os próprios gates de A usavam suas regras, por isso passar nos gates e falhar no preview compartilhado era possível.

## Consequências

- A falha de salvar relatada no preview não prova que A falha com seu próprio backend.
- A recomendação de Terra baseada nessa observação fica retirada até reteste isolado.
- Custos, achados originais dos julgadores e a decisão de manter os dois implementadores continuam válidos como registros, sem reescrever o histórico.
- O aceite e código integrado de B não serão alterados; B foi testado com suas próprias regras.
- O erro do preview não apareceu explicitamente nos oito pareceres históricos consultados para A. Os julgadores já apontavam outras lacunas, não esse conflito ambiental.

## Correção e verificação

Status: corrigido e validado localmente. Cada candidato deve receber projeto, auth, Firestore, Functions e portas próprios; regras e fontes vêm de sua worktree. O seed deve repetir dados equivalentes em destinos distintos. Nenhum app de candidato é modificado.

A reprodução local deve usar o payload realmente produzido por A e demonstrar: A→regras A aceita; A→regras B rejeita; B→regras B aceita. Conferir também que documentos não aparecem no outro backend. Não atribuir causa definitiva ao clique histórico sem rastreio correspondente; a reprodução demonstra o mecanismo ambiental.

Sem chamadas pagas, sem alteração de teto, sem revogar aceite e sem atribuir correção manual aos modelos.

## Resultados comprovados

| Caso | Resultado |
| --- | --- |
| Payload real de A → backend A | HTTP 200 |
| Payload real de A → backend B | HTTP 403: evidenceJson ausente |
| Payload real de B → backend B | HTTP 200 |
| Documentos de A consultados no backend B | Nenhum |
| UI A: clicar, persistir, recarregar | Passou; um snapshot, um feedback, sem erros de navegador |
| UI B: clicar, persistir, recarregar | Passou; um snapshot, um feedback, sem erros de navegador |

A reprodução confirma o mecanismo ambiental; não existe captura da requisição do clique histórico. Assim, a observação antiga é marcada como contaminada pelo ambiente, não como defeito funcional confirmado de A. O reteste isolado confirma que A salva.

[Resultados da API](repro-preview-isolation.json) · [Resultados do navegador](preview-isolado-ui.json) · [Print A](preview-isolado-A.png) · [Print B](preview-isolado-B.png) · [Auditoria](auditoria-isolamento-preview.json).

## Prevenção e preservação

- Projeto, Auth, Firestore, Functions, hub, logging, websocket e demais portas distintos para A, B e diagnóstico.
- Regras e funções precisam apontar para dentro da própria aplicação; referências cruzadas são bloqueadas.
- Configuração Vite do diagnóstico não sobrescreve a original.
- Seed usa destinos locais ativos conhecidos e padrões equivalentes; nenhum fallback silencioso para o backend rival.
- Worktrees e revisões originais intactas, pareceres originais e respostas humanas preservados. A errata é registrada separadamente em benchmark.observation_reclassified.
- 172 testes completos e sete testes focados após o guard final, TypeScript/lint/build aprovados. Sem chamadas pagas, sem alteração do orçamento ou do aceite.

Os julgadores revisam o pacote do candidato e não tinham o código do preview compartilhado; não avaliar esta falha de ambiente como erro do julgador sem acesso ao problema. Implementadores e julgadores continuam sequenciais. Paralelizar os julgadores requer um ajuste separado de reserva, logs e persistência; os gates locais precisam de fila ou emuladores independentes.

## Próximo passo do operador

Não é necessário refazer o aceite de B nem executar resume por causa deste ajuste. Se quiser rever A/B, reabra o preview e recrie os usuários/histórico locais:

```bash
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness preview curation-like
```

Abra A em 3124 e B em 3123. Após concluir o tutorial, em outro terminal, execute `yarn harness demo-seed --all-local-users`.

Para seguir com a próxima entrega autorizada, encerre o preview com Ctrl+C. Se ainda não iniciou, execute `yarn harness run curation-dislike`. Caso já tenha iniciado e parado, use `yarn harness resume curation-dislike`. O agente não iniciou nenhuma dessas execuções durante a correção.
