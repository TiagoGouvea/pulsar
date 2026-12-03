# Parecer técnico final — curation-storage

Recomendo aceitar **A com intervenção manual**, revisão `9deca11a47d3daf5305d9e8e0b85eac67ef8deb8`. Esta tarefa entrega persistência e segurança; não exige avaliação de uma interface nova. O aceite e a integração continuam sendo decisão do operador.

## Evidências

- Seis gates e 546 testes da aplicação aprovados, incluindo 36 E2E sem falhas ou casos flaky.
- DeepSeek e Haiku aprovaram A às 15:57–15:58 de 28/11/2026. Ambos preferiram A, com quatro observações minor do DeepSeek e duas do Haiku; nenhum major/blocker em A.
- B permanece reprovado nos gates e não foi reenviado aos julgadores.
- A entrega recebeu intervenção manual documentada. Seu resultado atual não representa sucesso autônomo do GLM.

## Tratamento das observações

| Observação | Parecer do orquestrador |
|---|---|
| Callback real após troca de sessão | Melhoria futura de cobertura. Cancelamento e callbacks tardios estão cobertos por mocks; isolamento também foi demonstrado no emulador. Não há vazamento reproduzido. |
| Coleções retiradas da lista totalmente fechada | Necessário para permitir documentos válidos ao proprietário. Payloads sem schema continuam negados; os testes alterados foram aprovados por seus hashes exatos. |
| Tipos de datas e campos internos nas Rules | Tipos inválidos falham fechado; o allowlist nega campos internos. Verificações redundantes precisam considerar o limite de expressões já encontrado. Não há abertura de acesso demonstrada. |
| Idempotência, relógio e concorrência | Observação positiva: IDs determinísticos, timestamps do servidor e concorrência real estão cobertos. |
| Ownership, limites e imutabilidade | Observação positiva do Haiku, sem lacuna crítica identificada. |
| createdAt versus relógio do motor | O contrato pede timestamp do servidor e desacoplamento do relógio do motor. Não há correção necessária nesse ponto. |

Nenhuma observação exige nova implementação ou rodada paga antes do aceite. Os pareceres e achados originais permanecem preservados.

## Próximo passo

```sh
cd /Users/tiagogouvea/www/treinamento/Pulsar/harness-unified
nvm use
yarn harness accept curation-storage A
```

O comando integra e faz commit da aplicação; não chama modelos. Não repetir review ou resume nesta tarefa. Após o aceite, `yarn harness run curation-like --check` consulta a reserva da próxima tarefa sem chamar modelos. Não iniciar a implementação seguinte antes de conferir o resultado.

Teto total: US$ 5; reservas pendentes: US$ 4,45; disponível: US$ 0,55. Reservas são exposição, não cobrança conciliada. O operador iniciou os dois julgamentos; esta análise e o ajuste das mensagens não fizeram chamadas adicionais.

Evidências locais: `.harness/runs/4-curadoria/tasks/curation-storage/comparison.json`, `A/gates.json` e chamadas `5c2d4729-3f68-4068-ac3e-0352f415855e` (DeepSeek) e `b59f6b5e-7ce8-4e52-be11-9fe609d0955b` (Haiku).
