# Revisão manual — curation-history · candidato A

## Intervenção (01/12/2026, autorizada pelo operador)

Revisão avaliada: `cf9e4b2b44e343f795ef159858c696d8adb73f7b`, sobre a revisão `78c54d29d9cd17f02a6bcd6fca95f0ed64edd774` do `glm-5.3`.

Motivo: o A passou a montar a sigla do indicador só a partir dos indicadores atuais; para um indicador removido mostrava o ID cru (`gone-factor → gone-result`), contra o comportamento aceito na timeline e contra a asserção original `GON → ERE`.

Alterações manuais, somente em `pulsar-unified/src/features/curation/`:
- `history.ts`: `snapshotIndicatorLabels` usa a abreviação guardada no snapshot (`sigil`) quando o indicador não existe mais, nunca um ID nem um nome.
- `saved-timeline-ui.test.tsx`: restaura a asserção original `GON → ERE` (e os fixtures `sigil`) alterados pelo A na correção 2.
- `history.spec.ts` (teste criado pelo próprio A nesta tarefa): a asserção que fixava o ID cru passa a esperar as siglas guardadas (`EXE`, `ENE`).

Remoção de teste: `SavedInsightDetailPage.test.tsx` foi apagado pelo A junto com a página que ele mesmo criou e removeu na tarefa; o arquivo nunca existiu na base aceita. O harness passou a permitir aprovar a remoção apenas desse tipo de arquivo.

Não atribuir estas alterações ao `glm-5.3` no benchmark.
- `tests/rules/saved-history.integration.spec.ts`: a asserção de leitura sem indicadores passa a esperar as siglas guardadas (`EXE`, `ENE`), na mesma linha da correção acima.
