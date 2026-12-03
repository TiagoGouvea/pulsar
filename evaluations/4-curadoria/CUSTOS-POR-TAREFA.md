# Custos das duas primeiras entregas — etapa 4

Valores estimados das APIs acionadas pelo harness, incluindo chamadas interrompidas, correções e revisões. Não representam fatura conciliada nem incluem a conversa com o orquestrador ou tempo humano. Snapshot até o evento 1264.

| Entrega | Implementações, correções e julgamentos | Reflexões | Total estimado |
| --- | ---: | ---: | ---: |
| Persistência e segurança | US$ 2.5272 | US$ 0.3325 | **US$ 2.8596** |
| Curtir e salvar | US$ 2.1429 | US$ 0.2851 | **US$ 2.4280** |
| **Total** | US$ 4.6701 | US$ 0.6176 | **US$ 5.2877** |

Apenas US$ 0.017193 estão comprovados pela conciliação registrada. É confirmação parcial, não o gasto total da etapa. Reservas e teto não são somados ao consumo estimado. Os testes locais e esta consulta não iniciam modelos.

## Fonte e precisão

[Dados por chamada](custos-por-tarefa.json). O custo produtivo vem de calls/<callId>/result.json; reflexões são somadas separadamente pelos eventos call.request_usage de phase=reflection. Assim, o mesmo custo produtivo não é somado duas vezes. As 31 chamadas possuem custo produtivo salvo. Duas chamadas antigas de storage têm diferença total de US$ 0,0187599223 entre a estimativa da sessão e as linhas primárias instrumentadas; foi conservada a estimativa completa da sessão, com a diferença exposta no JSON. São estimativas, sem afirmar cobertura de cobranças desconhecidas do provedor.

## Resultado e preservação do benchmark

- Persistência: A foi integrado; B falhou nos gates. A teve correção manual documentada.
- Curtir: B está elegível após correção manual e foi escolhido na avaliação humana. A continua registrado com achados major. A falha humana de salvar ocorreu no preview compartilhado de B; A salvou no reteste isolado (INC-4-022), portanto essa falha não deve ser atribuída ao GLM. O aceite de B ainda não aparece no ledger deste snapshot.
- O aceite acrescenta task.accepted com taskId, candidateId, revision e actor=human. Não apaga a comparação, chamadas, custos ou feedback do outro candidato. Não cria um rótulo genérico “modelo ruim”: o resultado e suas causas são por tarefa.

Arquivos do resultado de curtir:

- [Comparação e achados dos dois candidatos](../../harness-unified/.harness/runs/4-curadoria/tasks/curation-like/comparison.json).
- [Avaliação humana](../../harness-unified/avaliacao-curation-like.md).
- [Eventos e aceite](../../harness-unified/.harness/runs/4-curadoria/events.jsonl).
- [Registro de incidentes](PROBLEMAS.md).

As correções manuais são identificadas separadamente e não demonstram sucesso exclusivo de GLM ou Terra.
