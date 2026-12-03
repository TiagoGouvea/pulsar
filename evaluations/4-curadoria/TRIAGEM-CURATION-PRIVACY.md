# Triagem — curation-privacy (versão mínima)

Análise do orquestrador, não do implementador nem de um novo julgador. Nenhuma resposta original foi editada.

## Resultado
- **B** (`gpt-6.1-terra`, revisão `26aae003`): 5/5 gates. Haiku aprovou (2 achados). DeepSeek reprovou com 1 `major`: snapshots legados sem template ou sigla têm a frase reduzida a números em modo siglas, o que degrada a leitura histórica. É uma escolha conservadora (nunca expor nome), não um vazamento.
- **A** (`glm-5.3`, revisão `0a184e07`): DeepSeek aprovou; Haiku reprovou com 2 `major`. Nas duas correções, o A quebrou o teste de Rules do bloqueio por exclusão de conta (`firestore.rules.spec.ts:1548` e `:1579`: "Expected request to fail, but it succeeded") e a segunda correção não alterou o código da aplicação (sem progresso). Gates reprovados, correções esgotadas.

## Decisão
Aceitar B com `--override-judges`, como autorizado pelo operador para a tarefa 7 (aceite sem teste, com o teste único no final). Não gastei a correção restante do B para tentar remover o `major` do DeepSeek, para preservar o saldo da tarefa 8.

## Para o teste final
Conferir o modo siglas em dashboard, timeline e detalhes, inclusive uma conclusão antiga: ela pode aparecer só com números.
