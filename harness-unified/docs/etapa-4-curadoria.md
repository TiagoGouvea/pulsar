# Etapa 4 — Curadoria

Preparado em 28/11/2026. Branch selecionado pelo operador: `codex/4-curadoria`. Aplicação: `pulsar-unified/`. Este documento especifica o trabalho dos modelos; preparar o harness não implementa a curadoria na aplicação.

## Comandos para iniciar

Na pasta `harness-unified`, sem os previews antigos ocupando os emuladores:

```sh
nvm use
yarn harness validate
yarn harness preflight
yarn harness plan-check
yarn harness run curation-storage --check
yarn harness run curation-storage
```

Somente o último comando chama modelos. O preflight é local: confirma catálogo, esforço, credenciais presentes e fontes; não gera tokens, instala dependências ou verifica saldo remoto. Uma autenticação aceita no catálogo não prova que uma geração real será aceita.

O harness usa a revisão Git atual como base dos candidatos. A preparação deve estar revisada e commitada antes do piloto, conforme o fluxo do projeto. Não trocar de branch durante uma tarefa iniciada.

## Protocolo e limites

- A: GLM 5.3, OpenRouter, Pi, esforço `high`.
- B: GPT-6.1 Terra (`codex-mid`), OpenAI direta, Pi, esforço `medium`.
- Julgadores: DeepSeek V4.1 Flash 1017 e Claude Haiku 5.5, OpenRouter, esforço `off`, sem ferramentas; avaliar o mesmo pacote imutável dos candidatos com gates aprovados.
- Mesmas ferramentas, fontes, base Git, dados e gates para os implementadores. Esforços nativos não equivalem a uma quantidade idêntica de raciocínio entre famílias; registrar os parâmetros efetivos.
- Piloto autorizado: somente `curation-storage` e `curation-like`, sequenciais. Todas as oito tarefas estão no plano; as outras seis ficam bloqueadas pela allowlist mesmo com saldo restante.
- Teto combinado: **US$ 5**, somando os dois provedores, implementações, julgamentos, correções, reflexões e recuperações. Não são US$ 5 por tarefa ou modelo. Nenhum aumento automático.
- Por rodada inicial: US$ 0,70 por implementador, US$ 0,10 por julgador e US$ 0,10 de margem de auxiliares por ator: US$ 2,00 por tarefa, US$ 4,00 para as duas rodadas iniciais. Reserva não é previsão de cobrança. Correções ou reavaliações podem esgotar o restante antes da conclusão do piloto.
- Até duas correções por candidato, compartilhadas entre gates e julgamentos; US$ 0,25 e 10 minutos por correção. Reavaliações de uma revisão alterada também consomem orçamento. Não iniciar correção sem saldo suficiente para sua reserva.
- Implementação primária: 30 minutos, extensão por progresso até 45 minutos; julgadores: 5 minutos. Até 8.192 tokens de saída por requisição primária, 2.048 na recuperação e 1.024 na reflexão. Recuperação/reflexão: reserva individual de US$ 0,05 e prazo de 60 segundos.
- Custos SDK são estimativas. Uma resposta em trânsito pode ultrapassar o limite estimado ao terminar; não há promessa de corte exato de cobrança pelo provedor. Manter reservas incertas até evidência de conciliação. Teto do harness não deposita créditos nem altera limites da OpenAI/OpenRouter.
- `calls/<id>/usage.jsonl` e eventos `call.request_usage` registram tokens, resposta do provedor quando disponível, esforço no protocolo e custo estimado por fase. `costs` separa essas estimativas de reservas e cobranças conciliadas. Não somar estimativas por requisição às estimativas produtivas: são visões sobrepostas.
- Reflexões são arquivadas no mesmo contexto, com ferramentas desativadas e fora dos prompts produtivos posteriores. O benchmark não atribui correções humanas ao modelo.

Rotas e preços de referência: [OpenAI Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra), [OpenRouter GLM](https://openrouter.ai/z-ai/glm-5.3), [DeepSeek](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1017), [Haiku](https://openrouter.ai/anthropic/claude-haiku-5.5). Os preços e o cache efetivo podem variar; a conciliação continua dependendo do provedor. A chave de geração OpenAI já configurada é exclusiva deste projeto; não usar login ChatGPT nem migrar para CLI.

## Fontes e decisões do produto

Fontes oficiais: [especificação funcional, seção 6.4](../../docs/Pulsar_Especificacao_Completa.md), [arquitetura, seção 3.5](../../docs/Pulsar_Arquitetura_e_Implementacao.md), [REQ-4-001](../../harness-codex/docs/Pulsar_Requisitos_Rastreaveis.md). O `plan.json` fixa os hashes deste documento e da especificação funcional. As demais referências devem ser consultadas quando necessárias.

Contrato existente: `Insight.key`, `evidenceVersion`, métricas e período estão em `src/features/insights/types.ts`. `InsightCard`, `DashboardPage`, `useInsights`, `describe.ts` e `SavedInsightsPage` são os pontos de integração. O motor determinístico e os gráficos da etapa 3 estão aprovados: preservar resultados, lacunas, proporções e margens dos marcadores.

Regras comuns às oito tarefas:

1. Like salva snapshot imutável, privado, da conclusão daquele momento: hipótese/versão, frase estruturada, IDs e referências necessárias dos indicadores, métricas, amostra, janela e data de salvamento. A alteração posterior de registros ou nomes não reescreve a evidência histórica.
2. Dislike oculta a versão rejeitada após confirmação da persistência. A hipótese só reaparece com mudança material na evidência utilizada. Reformular frase, mudar nome, reordenar indicadores ou avançar o relógio sem novos dados válidos não basta. Definir e testar uma assinatura determinística da evidência realmente usada; não confiar somente na mudança superficial de `evidenceVersion`.
3. Sem reação: nenhum snapshot, histórico de pendências ou influência artificial sobre o cálculo. O cartão pode ser substituído pelo motor conforme sua relevância.
4. Usar `users/{uid}/insightFeedback` e `users/{uid}/savedInsights`. Proteger por UID, validar formato e tamanho, proibir atualização de snapshots. Não abrir permissões das coleções de IA/push ou usar regras amplas. Exclusão segura da conta continua removendo os recursos do usuário.
5. Modo privado troca nomes por siglas em todos os lugares, inclusive título, detalhes, gráficos e nomes acessíveis; não mascara números. Referências históricas não podem vazar nomes após recarga ou mudança da preferência visual.
6. Interface somente com rótulos, valores, estados, ações e erros curtos. Não criar textos de apoio, banners didáticos, tooltips explicativos ou explicações de regras por iniciativa própria. Reutilizar o design atual, alvos de 44px, teclado e larguras de 390/430px.
7. Testes devem demonstrar comportamento, concorrência, persistência e isolamento. Não remover assertions existentes nem adicionar skip/only para fazer passar. O teste atual de coleções fechadas escreve payloads inválidos; deve continuar negando esses payloads, enquanto novos testes cobrem os documentos válidos da curadoria. Se uma alteração de contrato exigir mudar assertion existente, explicitar o motivo e aguardar a aprovação exata pelo comando `approve-tests`.
8. Não implementar PWA, push, IA generativa, exportação ou edição manual da conclusão salva. Não trocar a biblioteca de gráficos nem refazer autenticação, indicadores ou registro diário.

## Oito tarefas e dependências

Cada tarefa tem cinco critérios no plano operacional. Piloto: tarefas 1 e 2. As tarefas 3–8 são planejamento, sem autorização para execução neste piloto.

| Nº | ID | Entrega | Dependências |
| --- | --- | --- | --- |
| 1 | `curation-storage` | Tipos, repositórios e Security Rules de reações e snapshots | Base aceita da etapa 3 |
| 2 | `curation-like` | Ação de curtir no cartão, persistência atômica e idempotência | 1 |
| 3 | `curation-dislike` | Dispensar versão com persistência e recarga | 2 |
| 4 | `curation-dedup` | Deduplicação e reaparecimento com evidência material | 3 |
| 5 | `curation-timeline` | Lista cronológica de conclusões salvas | 2 |
| 6 | `curation-history` | Detalhes históricos preservados | 5 |
| 7 | `curation-privacy` | Privacidade completa e estados de leitura/escrita | 4 e 6 |
| 8 | `curation-integration` | E2Es integrados, segurança e regressões | 7 |

Validações do controlador: `typecheck`, `lint`, `test` (inclui regras e exclusão de conta nos emuladores), `build` e `test:e2e:emulators`. Os modelos acrescentam testes focados na própria tarefa; o controlador executa os gates depois do bloco. Dependências só avançam após o aceite humano e integração da versão escolhida.

## Avaliação humana

O harness cria `avaliacao-<taskId>.md` com comandos no início, cinco perguntas e comandos de continuação no fim. As perguntas cobrem a tarefa atual; registrar A/B/empate/nenhuma/não avaliado, comentários e intervenção manual. A/B identificam os previews, enquanto nomes dos modelos continuam visíveis nos logs: esta operação não é um experimento humano totalmente cego.

Para a tarefa de persistência não haverá nova tela: verificar gates, casos de Security Rules, código e evidências dos dois candidatos. Na tarefa de like, repetir o clique, recarregar, simular erro de gravação e verificar no emulador o snapshot e o feedback, mantendo os dois usuários isolados. A timeline e o dislike ainda não são entregas do piloto.

## Comandos para continuar

Retomar **somente se a tarefa iniciada interromper**:

```sh
nvm use
yarn harness resume curation-storage
```

Depois de a comparação terminar, avaliar e aceitar apenas um candidato elegível:

```sh
yarn harness preview curation-storage
# Em outro terminal, depois da avaliação: escolher A OU B.
yarn harness accept curation-storage A
# Ou, no lugar do comando anterior:
# yarn harness accept curation-storage B
yarn harness run curation-like --check
yarn harness run curation-like
```

Para testar a segunda tarefa, depois que sua comparação terminar:

```sh
yarn harness preview curation-like
# Em outro terminal, com os dois usuários locais já criados pelo tutorial:
yarn harness demo-seed --all-local-users
# Avaliar, preencher avaliacao-curation-like.md e escolher A OU B:
yarn harness accept curation-like A
# Ou: yarn harness accept curation-like B
```

Interromper o preview com Ctrl+C antes de executar gates ou iniciar outra tarefa, para liberar as portas dos emuladores.

Consultar custos, validar parciais sem modelos ou pedir revisão explícita:

```sh
yarn harness status
yarn harness costs
yarn harness costs 3-insights
yarn harness resume curation-like --gates-only
yarn harness revise curation-like A --check
# Somente depois de conferir saldo e feedback:
# yarn harness revise curation-like A
```

Para uma interrupção da segunda tarefa, usar `yarn harness resume curation-like`. `--gates-only` não corrige nem julga. `revise` chama modelos e consome o mesmo teto de US$ 5. `accept` integra sem inferência. Após aceitar as duas tarefas, o harness pausa e bloqueia as outras seis. Nenhuma verba extra está autorizada; não executar `budget add/set` nem remover a allowlist para continuar sem nova decisão do operador.
