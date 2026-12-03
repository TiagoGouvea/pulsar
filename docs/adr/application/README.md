# ADRs aceitos — Aplicação Pulsar

Aprovados pelo Tiago em 29/11/2026. Devem ser lidos e seguidos antes de implementar ou revisar mudanças no respectivo escopo.

Aplicam-se às mudanças e dependências exercitadas pela tarefa. Não autorizam reescrita de legado sem relação com a entrega. Conflitos com uma instrução explícita posterior do Tiago devem ser registrados; agentes não podem conceder exceções nem aprovar novas decisões por conta própria.

Propostas de modelos continuam propostas até decisão humana e formalização explícita. Os ADRs aceitos têm ID e metadados JSON no início; o controlador fixa seus hashes para a tarefa.

| ADR | Decisão |
| --- | --- |
| [APP-001](APP-001.md) | Contratos de persistência e validação |
| [APP-002](APP-002.md) | Limites e orçamento de expressão das Rules |
| [APP-003](APP-003.md) | Confirmação de servidor antes do sucesso |
| [APP-004](APP-004.md) | Snapshots históricos imutáveis e estruturados |
| [APP-005](APP-005.md) | Sessão e isolamento por UID |
| [APP-006](APP-006.md) | Integração com o payload e repositório reais |
| [APP-007](APP-007.md) | Evolução de contratos sem enfraquecer testes |
| [APP-008](APP-008.md) | Assinatura material por tipo de insight · *regra de domínio* |
| [APP-009](APP-009.md) | Estabilidade da identidade material da curadoria · *regra de domínio* |
| [APP-010](APP-010.md) | Fallback determinístico para dislike legado · *regra de domínio* |
| [APP-011](APP-011.md) | Reconstrução de feedback legado por assinatura material · *regra de domínio* |
| [APP-012](APP-012.md) | Política para feedback legado não reconstruível · *regra de domínio* |
| [APP-013](APP-013.md) | Snapshot legado sem apresentação histórica · *regra de domínio* |
| [APP-014](APP-014.md) | Matchers compartilhados entre testes de UI e de Rules · *engenharia* |

**Tipos.** APP-001 a APP-007 e APP-014 são decisões de engenharia. APP-008 a APP-013 são regras de domínio da curadoria (o que conta como mesma evidência, o que acontece com dados antigos), aprovadas em 02/12/2026 a partir de propostas dos modelos em curation-dedup e curation-history. Usam o mesmo mecanismo para serem exigidas de implementadores e julgadores. Valem para tarefas novas; tarefas já julgadas não são reclassificadas.
