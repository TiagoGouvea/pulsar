# Revisão das alterações de testes — statistics B

Revisão Git avaliada: `1d8fde69692e416201c7a8486cf2aacedb4218df`.

O GLM alterou seis arquivos para atender ao pedido de linguagem simples e números em detalhes opcionais. Três são testes; o bloqueio compara assertions literais, portanto mudanças intencionais de texto também exigem aprovação explícita do operador. Nenhuma aprovação foi aplicada pelo assistente.

| Arquivo | Alteração revisada |
| --- | --- |
| `src/components/insights/InsightCard.test.tsx` | Espera a frase simples inicialmente, confere ausência dos detalhes e abre “Entender a análise” para conferir médias, amostra e ressalva. Continua verificando privacidade e números. |
| `src/features/insights/describe.spec.ts` | Atualiza frases esperadas; preserva médias, tamanhos de grupos, datas, sinais de Spearman, diferenças e preferências em assertions dos detalhes. Acrescenta verificação de texto responsável nos detalhes. |
| `src/pages/dashboard/DashboardPage.test.tsx` | Atualiza a frase e o texto introdutório; abre o painel do cartão correto antes de conferir os detalhes. |

Os arquivos do motor de cálculo e seus 61 testes não foram alterados nesta revisão. Em verificação independente local, os 225 testes unitários de B passaram. Os cinco gates oficiais e os novos julgamentos ainda são obrigatórios. Esta revisão não resolve automaticamente a lacuna anterior de reatividade de INC-3-020.

## Para aprovar estas alterações de testes e continuar

Leia o resumo e, se concordar, execute na pasta harness-unified, após encerrar os previews:

```bash
nvm use
yarn harness approve-tests statistics B 1d8fde69692e416201c7a8486cf2aacedb4218df
yarn harness revise statistics B --check
yarn harness revise statistics B
```

`approve-tests` é local e não chama modelos. A aprovação registra a revisão e hashes dos três arquivos, preserva o baseline original e não vale para futuras alterações nesses arquivos. Não aprova a implementação nem integra código. Arquivos de teste removidos e skip/todo/only continuam bloqueados.

`revise` reutiliza o código salvo, repete a validação local e só chama os julgadores após gates aprovados. Cada julgador reavalia as mudanças de B; os achados anteriores de A são preservados. Nenhum implementador será iniciado de novo para este mesmo feedback.

A tentativa interrompida registrou US$ 0,667163 estimados (US$ 0,257856 no GLM + US$ 0,409307 no Gemini); não houve resposta final de nenhum deles. Reservas pendentes totais: US$ 14,75; teto autorizado US$ 16,00; saldo para reservar US$ 1,25. Dois julgamentos pendentes requerem reserva planejada de US$ 1,00 incluindo margens. Reservas não são cobrança final e não foram liberadas/conciliadas.
