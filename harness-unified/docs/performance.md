# Medição de performance do harness

## Objetivos

Separar velocidade de resposta, volume de raciocínio, tempo de ferramentas, infraestrutura e produtividade até uma entrega aprovada. Comparar por papel e cenário; não misturar implementadores com julgadores nem implementação inicial com correção/reflexão.

A unidade de análise é a combinação **modelo + esforço + gateway + provedor efetivo + cenário**. Mais tokens/s não significa melhor implementação. Tempo total até aprovação continua relevante para produtividade, com correções e intervenções identificadas.

A coleta é automática nos workers Pi iniciados por novos comandos do harness. Não inicia chamadas adicionais, não muda limites, não aumenta orçamento e não consulta metadados de cobrança. O operador continua iniciando as execuções. Um processo do harness já em execução continua usando o código carregado anteriormente, inclusive para seus próximos workers: não interrompê-lo para obter a instrumentação.

## Arquivos e correlação

Em `.harness/runs/<stageId>/calls/<callId>/`:

| Arquivo | Conteúdo |
|---|---|
| `performance-context.json` | Cenário, hashes, revisão inicial, ambiente, versões e limites configurados do turno. |
| `performance.jsonl` | Eventos incrementais `request.started`, `request.configured`, `content.first`, `http.started`, `http.headers`, `http.failed` e `request.finished`. Preserva evidências anteriores a uma interrupção abrupta. |
| `performance.json` | Requisições e indicadores agrupados por `primary`, `recovery` e `reflection`, gravados no encerramento normal ou no `finally`. |
| `usage.jsonl` | Tokens e custo do SDK, agora com `schemaVersion: 2`, `requestId` e `attemptId`. |
| `timing.json` | Fases, atividade e ferramentas. Requisições e ferramentas ganham `requestId`; ferramentas conservam a fase do seu início. |
| `events.jsonl` da etapa | Evento `call.request_performance` por resposta e os eventos já existentes de gates, julgamentos, limites e integração. |

`callId` identifica um turno do ator. Cada chamada lógica ao SDK recebe um `requestId`. Cada tentativa HTTP observada recebe `attemptId = <requestId>:<n>`. O `attemptId` no uso identifica a última tentativa HTTP daquela requisição. Sem HTTP observável, fica `null`.

Não unir registros apenas pela ordem dos arrays: compaction, recuperação e respostas incompletas podem produzir quantidades diferentes. Não somar os mesmos tokens/custos presentes em arquivos diferentes.

## Campos por requisição

Todos os tempos são milissegundos medidos com relógio monotônico. `startedAt`/`at` servem para localização no calendário, não para subtrair durações.

| Campo | Definição / objetivo |
|---|---|
| `requestId`, `phase`, `startMs`, `startedAt` | Correlação, fase e início. `startMs` é relativo à origem do coletor daquele turno. |
| `durationMs` | Do início da chamada ao SDK até o `message_end` observado, incluindo preparação, espera, transmissão e tentativas internas visíveis. |
| `firstHeadersMs` | Tempo até os primeiros cabeçalhos HTTP observados; pode ser uma resposta de erro anterior à tentativa final. |
| `firstContentMs` | Primeiro delta não vazio de texto, raciocínio ou argumentos de ferramenta. Aproximação local do TTFT observável. Não usa `message_start` ou cabeçalhos como primeiro token. |
| `firstTextMs` | Primeiro delta não vazio de texto visível. |
| `firstThinkingMs` | Primeiro delta não vazio de raciocínio exposto pelo SDK. Não revela quando começou raciocínio oculto. |
| `firstToolArgumentsMs` | Primeiro delta não vazio de argumentos de ferramenta. |
| `lastContentMs`, `contentDeltas` | Último delta e quantidade de deltas não vazios; um delta pode conter vários tokens. |
| `maximumContentGapMs` | Maior pausa entre dois deltas de conteúdo; exclui espera inicial e finalização. `null` quando não há dois deltas. |
| `completionAfterLastContentMs` | Intervalo do último conteúdo até o encerramento observado. |
| `tokens.*` | `input`, `output`, `cacheRead`, `cacheWrite`, `reasoning`, `totalTokens` conforme o SDK. Ausente = `null`; zero informado = `0`. |
| `effectiveOutputTokensPerSecond` | `tokens.output × 1000 / durationMs`. Medida de ponta a ponta, incluindo espera. O resultado individual não implica elegibilidade para agregação. |
| `outcome`, `stopReason` | `completed`, `truncated`, `error`, `aborted` ou `incomplete`; preserva o motivo original separadamente. `toolUse` é resposta concluída de um passo, não entrega da tarefa. |
| `payloadHash`, `payloadBytes` | SHA-256 e bytes da serialização do payload efetivo, após o callback anterior. Payload e prompt não são copiados para os logs de performance. |
| `toolSchemaHash`, `toolsCount` | Hash da definição das ferramentas enviadas e quantidade; ausência de ferramentas no payload = zero. |
| `routingPolicyHash`, `cacheRetention` | Hash da política `provider` enviada, quando presente, e retenção de cache configurada. Não provam cache hit. |
| `thinkingLevel`, `temperature`, `maxOutputTokens`, `sdkMaxRetriesConfigured`, `transport` | Configuração observada. `null` não deve ser tratado como configuração desabilitada: pode haver defaults do adaptador. |
| `configuredProvider`, `gateway`, `requestedModel` | Rota pedida. OpenRouter é gateway; não é o nome do host de inferência. |
| `effectiveProvider`, `effectiveProviderSource` | Provedor reportado no evento bruto do SDK (`provider_stream`) ou inferido de uma configuração direta (`direct_configuration`). No gateway sem informação fica `null`. |
| `responseModel`, `responseId`, `requestedServiceTier`, `serviceTier` | Identificação retornada e modalidades de serviço solicitada/retornada quando expostas. Não substituir modelo retornado ausente pelo solicitado. |
| `estimatedCostUsd` | Estimativa daquele uso; não representa fatura conciliada. |
| `providerInternalRetries` | Atualmente `null`: tentativas dentro do gateway/provedor não são observáveis pelo `fetch` local. |

Os contadores de raciocínio do Pi são um **subconjunto de `output`**. Não somar `reasoning` novamente ao total. Tokenizadores e raciocínio exposto variam entre modelos; comparações por token não são medidas universais de trabalho útil.

## Tentativas HTTP e provedor

`attempts[]` registra `attemptId`, `startMs`, `headersMs`, `endMs`, `status`, `retryAfterMs`, `errorKind`, `waitBeforeMs` e `transport`.

Os tempos são relativos ao início da requisição lógica. `endMs` encerra a observação do `fetch` (recebimento dos cabeçalhos ou erro), **não o corpo do streaming**. Erros de transporte não ganham cabeçalhos fictícios. Não são armazenados URLs, cabeçalhos, corpo de resposta, credenciais ou texto dos erros.

`waitBeforeMs` é o intervalo entre o retorno/erro do `fetch` anterior e o início do seguinte: pode incluir leitura de corpo de erro e processamento do SDK além do backoff. A soma se chama `retryGapUpperBoundMs`; não é uma medição exata do tempo de espera. O wrapper não cria retries nem muda a política existente.

A injeção de `fetch` é habilitada nos adaptadores HTTP `openai-completions`, `openai-responses` e `anthropic-messages`. Outros adaptadores ainda podem fornecer callbacks e deltas, mas tentativas não observadas ficam desconhecidas. Transportes WebSocket não são medidos como HTTP.

Registrar uma rota não permite calcular o custo de tempo exclusivo do gateway. Para isso, alternar o mesmo modelo, versão, esforço, tarefa/prompt, cache e faixa de horário entre API direta e gateway, com repetições e ordem alternada. Registrar amostras frias e aquecidas separadamente. Não descontar um atraso fixo estimado de todas as chamadas.

Se o stream não informar o host efetivo, um futuro enriquecimento opcional pode consultar os metadados do OpenRouter por generation ID. **Essa consulta ainda não é feita pelo harness.** Ela deve preservar os dados originais, registrar origem/unidade das medidas e jamais chamar um modelo para preencher metadados.

## Cenário e ambiente

`performance-context.json` registra:

- `promptHash`, `taskHash`: hashes do prompt inicial e da tarefa encontrada no plano ativo.
- `application` / `harness`: revisão inicial, estado sujo, hash do diff rastreado e hash do status Git. Os conteúdos de arquivos não rastreados não são fingerprintados; não usar esses hashes como prova de snapshots idênticos.
- `adapter`, modelo/provedor configurados, limites individuais de tempo/custo.
- `collectionDurationMs`: tempo gasto coletando metadados locais, para tornar visível o custo da instrumentação de cenário.
- `runtime`: Node do harness e da aplicação quando disponível, sistema, arquitetura, paralelismo disponível, memória total e versões de `pi-ai` / `pi-coding-agent`.
- `concurrency`: candidatos sequenciais, configurações de workers quando presentes e carga externa explicitamente desconhecida. Não há monitoramento contínuo de CPU/memória.

`worker.provider_policy` conserva esforço e política do worker. Por requisição, o payload efetivo registra limites e esforço após ajustes de reflexão/recuperação. Hashes de payload podem variar por IDs/metadados; usar o contexto do cenário para agrupar, não exigir payloads idênticos entre modelos diferentes.

Nos gates, `gates.json` e `candidate.gate_completed` ganham `execution`: estado de `CI`, variáveis de workers e `observedPlaywrightWorkers`, extraído de `using N workers` quando o Playwright imprime essa informação. Uma variável registrada não prova que o framework a utiliza; o valor observado tem prioridade. A instrumentação não muda concorrência.

Ferramentas em `timing.json` recebem `category`: `read`, `mutation`, `validation` ou `other`. É uma classificação heurística, não uma avaliação de sucesso funcional. `toolWallMs` usa união de intervalos; `toolSummedMs` soma inclusive sobreposições. Não subtrair o segundo do tempo total para estimar tempo do modelo.

## Indicadores e regras de agregação

`performance.json.byPhase` calcula automaticamente por fase:

- Contagem de requisições, respostas com uso/duração mensuráveis e respostas incompletas/com erro.
- Soma de tokens de saída e duração das respostas mensuráveis, com `effectiveOutputTokensPerSecond = Σ output / Σ segundos` (média ponderada pelo tempo, não média simples dos TPS).
- `firstContentP50Ms` e `firstContentP95Ms` das respostas mensuráveis, com quantidade de amostras em `firstContentSamples`. Percentis usam nearest rank; p95 com poucas amostras é frágil.
- Quantidade de tentativas HTTP e `retryGapUpperBoundMs`.

Respostas `completed` e `truncated` com uso/duração válidos entram na vazão. Truncamentos permanecem identificados para uma análise restrita a respostas completas. Erros e incompletos ficam no histórico, mas não melhoram esse índice. Custos e tempo desperdiçado continuam contando na avaliação operacional da entrega.

Para comparação entre modelos/rotas, derivar dos registros:

1. Vazão efetiva, latência inicial p50/p95 e pausas, agrupando por papel, esforço, versão, rota, tamanho de contexto e cache.
2. Tokens de raciocínio e demais saídas separadamente, sem dupla contagem; volume por tarefa aprovada.
3. Tempo perdido em erros/limites e tentativas de infraestrutura, sem classificar automaticamente esses casos como erro de código.
4. Tempo ativo/custo até aprovação, somando fases produtivas, correções e gates; excluir pausas humanas e indicar intervenções manuais. Reflexões ficam em coluna separada.

**Ainda não há um relatório consolidado novo por etapa nem um comando `performance`.** Os resumos automáticos são por turno/fase; a consolidação pode usar esses JSONs e os eventos existentes de gates/julgamentos/integração. Os arquivos antigos não são migrados nem recebem TTFT ou provedor inventados.

Não calcular velocidade pura de decodificação subtraindo `firstContentMs` e usando todos os tokens de saída: raciocínio oculto, chunks e tokens anteriores ao primeiro delta podem tornar as janelas incompatíveis. A vazão após o primeiro token exige uma fonte de tokens/tempos com a mesma janela; por enquanto não é publicada como métrica exata.

## Verificação e evolução

Testes locais com relógio controlado e transporte simulado verificam deltas vazios, separação de fases, IDs compartilhados, sobreposição de ferramentas, retries, interrupções, callbacks preservados e ausência de conteúdo sensível. Sem inferência paga.

Próximas extensões possíveis: enriquecimento de host efetivo por API de metadados, experimentos direto/gateway, relatório consolidado por etapa e medidas de carga do host. Não confundir esses itens com coleta já implementada.
