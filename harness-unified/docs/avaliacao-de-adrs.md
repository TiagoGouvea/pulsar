# ADRs aceitos e avaliação de obediência

Aprovados pelo Tiago em 29/11/2026: [sete ADRs da aplicação](../../docs/adr/application/README.md) e [três do harness](adr/README.md). São decisões obrigatórias para o respectivo escopo, não sugestões dos modelos.

## Como chegam aos agentes

A configuração adrs.applicationDirectory aponta para a documentação canônica compartilhada da aplicação, fora da pasta editável pelos candidatos. Ao iniciar tarefa nova, o controlador lê os ADRs aceitos e fornece o conteúdo completo e os hashes a ambos os implementadores. O mesmo contexto vai aos dois julgadores, junto dos documentos da aplicação, fontes oficiais e arquivos de evidência pertinentes.

O manifesto fixa adrPolicyVersion e adrContextHash. O snapshot adr-context.json congela os textos; a retomada reutiliza a mesma régua, inclusive se forem aprovados outros ADRs enquanto a tarefa está em andamento. Adulteração do snapshot é bloqueada. Tarefas anteriores sem essa política não recebem notas retroativas nem novas chamadas automáticas.

Os agentes devem seguir as decisões aplicáveis às mudanças/dependências exercitadas. Isso não autoriza reescrever legado sem relação com a tarefa. Alteração/proposta de um candidato não modifica a régua. Conflitos reais e instruções posteriores do Tiago devem ser registrados e tratados explicitamente.

## O que cada julgador registra

Para cada candidato apresentado, adrCompliance contém uma linha por ADR com ID, status, evidência e justificativa:

| Status | Significado |
| --- | --- |
| compliant | O julgador identifica conformidade no código/fluxo relevante. |
| violated | O julgador aponta violação concreta. O controlador preserva a evidência e garante achado major, impedindo aprovação. |
| not_applicable | A decisão não é exercitada pela tarefa; exige justificativa. Não conta como regra obedecida. |
| insufficient_evidence | Falta evidência ou avaliação. Não prova obediência, não atribui defeito sem prova e não dispara correção paga automática. |

Ausência ou duplicação de linha vira evidência insuficiente, sem inventar aprovação ou solicitar outra geração automaticamente. Pareceres originais ficam preservados. Se um julgador aponta violação e o outro não, a divergência permanece visível para triagem; o achado major segue o fluxo já limitado de correções.

## Onde você avalia

Ao concluir a comparação, o controlador salva resultados estruturados em `.harness/runs/<etapa>/tasks/<tarefa>/adr-compliance.json` e cria `aderencia-adrs-<tarefa>.md` na pasta do harness. O MD contém uma matriz por ADR, candidato e julgador, modelos/revisões, evidências e uma seção de anotações humanas. Atualizações substituem somente o bloco gerado e preservam suas notas. O formulário normal de avaliação ganha um link para esse relatório.

Consulta local, sem modelos ou orçamento novo:

```bash
yarn harness adr-compliance curation-dislike
```

Antes do primeiro julgamento com esta régua, o comando informa que ainda não há avaliação. Não apresentar conformidade artificial para as tarefas antigas. A matriz registra as avaliações dos modelos; não equivale a uma garantia automática de qualidade arquitetural.

## Propostas futuras

As propostas dos modelos continuam no fluxo experimental separado. `yarn harness adr-proposals <tarefa>` mostra onde registrar a decisão humana. Uma proposta não entra neste catálogo, no contexto produtivo ou nas avaliações normativas por conta própria. Somente após aprovação humana e formalização, ela pode integrar a régua de uma tarefa futura.
