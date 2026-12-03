# Comparação dos implementadores — duas primeiras entregas

**Errata INC-4-022:** o preview conectava A ao backend de B. A falha humana de salvar não deve ser usada como defeito confirmado de A. A recomendação abaixo baseada nesse teste está retirada até reteste isolado; custos e achados originais permanecem. [Ocorrência](INCIDENTE-PREVIEW-COMPARTILHADO.md).

**Decisão vigente do operador (29/11): manter os dois implementadores GLM/Terra e os dois julgadores DeepSeek/Haiku. A sugestão de implementador único abaixo não foi adotada. Nenhuma configuração foi alterada por esta decisão.**

A = GLM 5.3 via OpenRouter. B = gpt-6.1-terra/codex-mid via OpenAI direta, ambos pelo Pi. Valores estimados das APIs do harness, incluindo implementações, correções, revisões humanas e reflexões. Os julgadores aparecem separadamente; não são atribuídos a um candidato. O custo da conversa do orquestrador e do trabalho manual não está incluído.

| Entrega | A — GLM | B — Terra |
| --- | ---: | ---: |
| Persistência e segurança | US$ 1.1643 | US$ 1.2569 |
| Curtir e salvar | US$ 0.5246 | US$ 1.3086 |
| **Total dos implementadores** | **US$ 1.6889** | **US$ 2.5655** |

| Composição | A — GLM | B — Terra |
| --- | ---: | ---: |
| Implementação/correções/revisões | US$ 1.6703 | US$ 2.0223 |
| Reflexões experimentais | US$ 0.0185 | US$ 0.5433 |

Julgadores das duas tarefas: US$ 1.0333. Total com todos os atores: US$ 5.2877. B custou 51.9% mais incluindo reflexões; excluindo reflexões, a diferença observada foi 21.1%. O desequilíbrio na coleta de reflexões limita a interpretação do total como eficiência da implementação. São estimativas, não comprovação de fatura.

## Qualidade observada

| Entrega | A — GLM | B — Terra |
| --- | --- | --- |
| Persistência e segurança | Escolhido após correções manuais; gates e dois julgadores aprovaram. | Reprovado nos gates; não foi integrado. |
| Curtir e salvar | Gates locais passaram, porém houve achados major nos dois julgadores. No preview antigo compartilhado, houve erro ao salvar; no reteste isolado salvou e restaurou corretamente. A atribuição daquele erro ao modelo foi retirada. | Escolhido após correção manual; gates e dois julgadores aprovaram. O humano confirmou salvar/restaurar. |

Ambos tiveram uma entrega escolhida. Nenhuma das duas entregas aceitas demonstra sucesso exclusivo do implementador: a persistência de A e o like de B receberam correções manuais documentadas. Não atribuir esses ajustes a GLM/Terra. A intervenção manual não teve um preço imputado nesta conta.

Interrupções por limites nas chamadas dos implementadores: A teve três por custo e uma por tempo; B teve uma por custo. São eventos de limites, não quatro defeitos funcionais contra um. Ambos usaram as duas correções automáticas em cada tarefa, e parte do retrabalho envolveu infraestrutura e problemas do harness. Não calcular taxa de qualidade simplesmente por call.failed.

## Próxima decisão

Sugestão anterior, retirada após o INC-4-022: experimentar Terra como implementador único. A evidência humana usada para essa preferência estava contaminada pelo backend compartilhado. A decisão vigente é manter GLM e Terra, com os dois julgadores. A preferência se apoia no último fluxo efetivamente validado pelo humano, não em uma conclusão de superioridade geral com apenas duas tarefas. GLM foi mais econômico e forneceu a base escolhida na persistência; não há evidência para descartá-lo como modelo ruim.

O modo produtivo atual é A/B; escolher um só exige preparar o fluxo individual e preservar a identidade dos atores e os resultados antigos. Este relatório não modifica configuração, orçamento ou uma execução. Não extrapolar a economia exata para tarefas futuras nem dispensar gates/julgamentos.

## Fontes

- [Dados por modelo e tarefa](comparacao-implementadores-piloto.json).
- [Cálculo por chamada e limitações](CUSTOS-POR-TAREFA.md).
- [Parecer final da persistência A](PARECER-FINAL-STORAGE-A.md).
- [Correção manual de B](INTERVENCAO-MANUAL-LIKE-B.md).
- [Avaliação humana do like](../../harness-unified/avaliacao-curation-like.md).
- [Comparação final do like](../../harness-unified/.harness/runs/4-curadoria/tasks/curation-like/comparison.json).
