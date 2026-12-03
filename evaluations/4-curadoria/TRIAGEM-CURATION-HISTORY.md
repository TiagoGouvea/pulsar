# Triagem do parecer Haiku — curation-history B

Revisão final de B: `4abcbbc` (`gpt-6.1-terra`, 5/5 gates na revalidação local com `CI=1`). A análise abaixo é do orquestrador, não do implementador nem de um novo julgador. Nenhuma severidade, elegibilidade ou resposta original foi editada.

## Resultado
- DeepSeek aprovou B (3 achados). Haiku reprovou B com 2 `major` e 5 `minor`. A ficou inelegível por gates (INC-4-029).

## Os dois major do Haiku
1. **Paridade UTF-16 × code points no limite de 32768** (`evidenceJson`). O próprio texto diz que não há *prova* da coincidência para todos os casos Unicode: é falta de evidência, não uma violação demonstrada. Pela regra do harness, falta de evidência não vira correção paga. O limite continua sendo coberto pelos testes de Rules existentes (APP-002).
2. **"Não enfraquecer testes existentes".** O mesmo achado afirma que "o diff não altera arquivos de teste pré-existentes" e que "não é enfraquecimento direto". Descrição contraditória com a severidade `major`, no mesmo padrão já triado em curation-dislike.

## O que não concluir
Esta triagem não prova ausência de defeitos nem substitui o teste humano. O Haiku também listou cobertura de teclado em desktop e de troca de sessão na UI como lacunas menores.

## Próximo passo humano
Testar B no preview (`yarn harness preview curation-history`, B em http://127.0.0.1:3123) e decidir o aceite. Como o Haiku reprovou, a integração usa `yarn harness accept curation-history B --override-judges`. Sem novas chamadas pagas.
