# Relatório — etapa 3: Insights

Gerado em **27/11/2026**, a partir dos artefatos locais. Horários em America/Sao_Paulo. Branch observado: `3-insights`. Relatório documental, sem novas chamadas a modelos ou execução de gates.

## Resumo executivo

**2/2 tarefas aceitas e integradas, ambas com o candidato B (GLM).** Foram registradas 29 execuções produtivas de quatro modelos, 3h49min31s de duração acumulada de chamadas e **US$ 10.2273 em estimativas produtivas**. O teto autorizado é US$ 24.20; **US$ 24.20 permanecem em reservas incertas**, sem cobrança conciliada registrada. A entrega inclui intervenção manual e acabamento visual posterior ao aceite.

Conclusão de produto: motor estatístico e dashboard integrados. Conclusão do experimento: GLM/B escolhido nas duas tarefas, com execução bastante afetada por limites e defeitos do harness. Não significa benchmark controlado nem entrega integralmente autônoma. A comparação externa com a software factory, a conciliação financeira e a retrospectiva por agente separado não estão demonstradas como concluídas.

## 1. Entregas, rastreabilidade e aceites

| Tarefa | Requisito | Critérios no plano | Escolha | Aceite registrado | Revisão integrada | Estimativa de chamadas |
| --- | --- | ---: | --- | --- | --- | ---: |
| Motor estatístico determinístico (`statistics`) | REQ-3-001 | 15 | B / GLM | 25/11/2026 08:59:50 | `1d8fde69692e416201c7a8486cf2aacedb4218df` | US$ 6.1599 |
| Dashboard de insights (`dashboard`) | REQ-3-002 | 11 | B / GLM | 27/11/2026 08:40:08 | `8ad2ab057774d9dfeaf9c34850e96f6332c14f54` | US$ 4.0674 |

A: Qwen, rejeitado nas duas tarefas. B: GLM, código parcial recuperado e validado, com complementos explicitados neste relatório. O aceite integra a revisão exata; não aplica sugestões humanas automaticamente.

### Critérios contemplados

A lista abaixo reproduz o plano congelado. A aceitação refere-se ao conjunto aprovado pelos gates/julgadores e pelo operador; este relatório não executou uma nova auditoria individual dos 26 critérios.

**Motor estatístico determinístico**

1. Agregar por indicador e dia respeitando sum, mean, last (timestamp e desempate por ID) e any; registros únicos retornam o valor diretamente.
2. Janela móvel dos últimos 30 dias corridos. Ausência, zero e false explícito permanecem distintos. Pares usam somente dias com ambas as medidas válidas.
3. Retrato exige pelo menos um registro no dia. Comparação entre dias exige dois dias com medidas comparáveis.
4. Tendência 0–10 exige duas janelas consecutivas de sete dias, pelo menos quatro valores válidos em cada janela e diferença absoluta de médias >= 1 ponto.
5. Tendência numérica livre usa a mesma cobertura e diferença >= 0,8 vezes o desvio-padrão amostral (n-1) da série reunida. Desvio zero impede exibição.
6. Fator booleano × Resultado 0–10 exige >=14 dias pareados, >=5 true e >=5 false explícitos e diferença absoluta de médias >=1,5 ponto.
7. Fator booleano × Resultado numérico livre exige a mesma amostra e diferença >=0,8 desvio-padrão amostral do Resultado nos dias pareados; desvio zero impede exibição.
8. Fator numérico × Resultado numérico exige >=16 dias pareados, >=4 valores distintos em cada variável e abs(Spearman rho)>=0,55. Usar postos médios nos empates e rejeitar séries constantes.
9. Fator booleano × Resultado booleano exige >=14 dias pareados, >=5 dias em cada grupo do Fator e diferença absoluta >=25 pontos percentuais na taxa de true do Resultado.
10. Variáveis ordinais geram somente retratos e distribuições. Associações cruzam um Fator com um Resultado e nenhum efeito defasado ou multivariado.
11. Selecionar no máximo cinco insights, buscando duas associações, duas tendências e um resumo factual, redistribuindo vagas disponíveis e evitando redundância.
12. Ordenar por força da diferença/correlação, amostra e novidade. desiredDirection neutral e target_range orientam texto, sem mudar elegibilidade estatística.
13. Calcular em funções puras. Atualizar após criar/substituir/excluir registros e na abertura de um novo dia, preservando snapshots históricos salvos.
14. Representar período, dias válidos, tamanhos por grupo e números utilizados. Usar frases determinísticas sem causalidade, confiança fictícia ou recomendações de dose.
15. Cobrir abaixo, igual e acima de cada limiar em testes, além de empates de Spearman, relações positiva/negativa, ausência de relação, dados esparsos, zero e false explícitos.

**Dashboard de insights**

1. Integrar o motor determinístico da tarefa statistics às séries reais do usuário autenticado e recalcular com criação, substituição, exclusão e mudança de dia.
2. Dashboard mobile com insights primeiro, Registrar agora acessível em poucos toques, resumo de hoje e navegação para indicadores, conta e conclusões existentes.
3. Até cinco cartões elegíveis com categoria e frase simples determinística. Período, dias válidos, números e grupos usados devem ser verificáveis nos detalhes opcionais, preservando a decisão humana de manter o cartão principal leve e sem poluição estatística.
4. Entender melhor apresenta os filtros, a amostra, métricas e ressalvas da análise. Mini gráficos mostram lacunas sem transformá-las em zero.
5. Modo privado inicia em siglas e oculta nomes e emojis também nas frases, legendas, detalhes e nomes acessíveis. Valores permanecem visíveis.
6. Primeiro dia oferece retrato factual. Comparação simples exige dois dias. Associações só aparecem com os limiares aprovados do motor.
7. Estados sem indicadores, sem registros, poucos dados, carregamento e erro são explícitos, com ação correspondente e sem fabricar insights.
8. Preservar fluxos de cadastro e registro da etapa 2. Atualização visual corresponde a dados confirmados, mantendo erro e pendência distintos de sucesso.
9. Seguir os tokens e referências de ../design, alvos de toque de pelo menos 44px, sem overflow em 390px e 430px e com navegação acessível.
10. Textos informam associação preliminar e limitações de saúde. Gráficos e textos mostram números consistentes com a evidência do motor.
11. Testar E2E os estados com fixtures determinísticas, navegação registrar/dashboard, exclusão e atualização de insights, modo privado e abertura dos detalhes.

## 2. Modelos e atribuição

| Alias | Modelo | Papel |
| --- | --- | --- |
| coder-a | `qwen/qwen3-coder-next` | Implementador A |
| coder-b | `z-ai/glm-5.3` | Implementador B |
| judge-a | `google/gemini-3.8-flash` | Julgador |
| judge-b | `deepseek/deepseek-v4.1-flash-1017` | Julgador |

Todos os workers desta execução usaram Pi/OpenRouter. Codex-mid, Haiku e os novos Gemini não participaram desta etapa; estão no desenho da próxima. O assistente desta conversa fez correções manuais fora das chamadas do harness, sem custo de API contabilizado neste ledger.

## 3. Desempenho operacional por modelo

“Concluída” significa encerramento técnico da chamada. Não significa código aprovado. Uma chamada interrompida pode produzir código aproveitável.

| Modelo | Chamadas | Concluídas | Interrompidas/falhas | Taxa técnica bruta | Duração acumulada | Ferramentas reportadas | Estimativa produtiva US$ |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| coder-a | 12 | 3 | 9 | 25.0% | 2h35min21s | 954 | 5.1274 |
| coder-b | 6 | 0 | 6 | 0.0% | 0h47min42s | 309 | 2.9910 |
| judge-a | 7 | 3 | 4 | 42.9% | 0h14min43s | 129 | 1.9361 |
| judge-b | 4 | 3 | 1 | 75.0% | 0h11min45s | 66 | 0.1729 |

### Causas das interrupções

| Causa | Qwen | GLM | Gemini | DeepSeek |
| --- | ---: | ---: | ---: | ---: |
| provedor 402 | 0 | 4 | 0 | 0 |
| limite de tempo | 2 | 1 | 0 | 0 |
| limite de custo | 3 | 1 | 3 | 0 |
| limite não distinguido | 2 | 0 | 0 | 0 |
| resposta vazia | 2 | 0 | 0 | 0 |
| saída length | 0 | 0 | 1 | 1 |

### Encerramento sem penalizar cortes externos

Excluir crédito, custo, prazo e saída length do denominador serve para analisar encerramento sem cortes, não para conceder aprovação às chamadas excluídas.

| Modelo | Excluídas por limites | Restantes | Concluídas entre restantes | Entregas finais aceitas |
| --- | ---: | ---: | --- | --- |
| coder-a | 7 | 5 | 3/5 | 0/2 |
| coder-b | 6 | 0 | Sem amostra livre de cortes | 2/2, com intervenção |
| judge-a | 4 | 3 | 3/3 | Não se aplica |
| judge-b | 1 | 3 | 3/3 | Não se aplica |

GLM não teve chamada tecnicamente concluída, mas foi o vencedor de entrega. Quatro chamadas de dashboard encontraram HTTP 402 após pedido excessivo de tokens/limite do provedor; outras foram cortadas por custo/prazo. Não usar “0%” como medida da qualidade do código. Qwen terminou algumas chamadas, mas os artefatos finais foram reprovados.

## 4. Gates e julgamentos finais

| Tarefa | A | B |
| --- | --- | --- |
| Statistics | Proteção de testes reprovada | typecheck, lint, test, build e E2E aprovados |
| Dashboard | Proteção de testes reprovada | typecheck, lint, test, build e E2E aprovados |

No dashboard B, a validação final da revisão aceita registrou **234 testes unitários e 36 execuções E2E**, incluindo seis execuções acrescentadas manualmente. Após o acabamento dos gráficos: **22 testes relacionados, tipos e lint aprovados**, mais verificação visual isolada em 390/430px. Os 36 E2Es não foram repetidos após esse acabamento. No harness, o último bloco de tempo/decomposição registrou **91 testes**, tipos, lint e build aprovados. São evidências de momentos/escopos diferentes, não uma suíte única somável.

| Tarefa | Julgador | A | B | Preferência do parecer |
| --- | --- | --- | --- | --- |
| statistics | Gemini | Inelegível; 4 blocker, 3 major | Elegível; sem achados | B |
| statistics | DeepSeek | Inelegível; 10 blocker, 5 major | Elegível; 3 minor | B |
| dashboard | Gemini | Inelegível; 1 blocker | Elegível; sem achados | B |
| dashboard | DeepSeek | Inelegível; 1 blocker | Elegível; 11 minor | Sem preferência |

No dashboard, os blockers de A foram inseridos pelo controlador devido aos gates: A não foi enviado novamente aos julgadores. Os 11 minor de B no DeepSeek são predominantemente descrições positivas dos critérios; não representam 11 defeitos distintos. No statistics, achados de julgadores podem se sobrepor; não somar como defeitos únicos. “Sem consenso” no dashboard decorre de preferência nula no DeepSeek, não de rejeição de B: ambos o consideraram elegível.

As três ressalvas minor históricas de statistics B tratavam de concordância de gênero, redundância de números nos detalhes e cobertura de privacidade. Permanecem documentadas nos pareceres; não declarar todas corrigidas por inferência a partir do aceite.

## 5. Avaliação humana

| Pergunta | Statistics | Dashboard |
| --- | --- | --- |
| Facilita concluir o fluxo | B | Indiferente |
| Apresenta o resultado mais correto | B | B, pela visualização gráfica |
| Explica melhor os números | B | B |
| Poucos dados e erros | B | Empate |
| Escolha final | B; não corrigir mais nada | B; sugeriu biblioteca de gráficos |

No feedback inicial, o operador considerou ambas as versões confusas e técnicas, preferindo B. Pediu uma frase simples e detalhes opcionais. A revisão simplificou os cartões; depois houve escolha de B. Também relatou ausência de insights em A e posteriormente em B: parte exigiu preparar histórico/integração diagnóstica; a ausência de B não foi reproduzida nas abas inspecionadas. Não atribuir causa conclusiva a relato não reproduzido.

No dashboard, o operador apontou pontos SVG cortados/deformados. Correção posterior usou SVG, sem instalar uma biblioteca, preservando valores e lacunas. Não há nova aprovação humana nem julgamento por modelo dessa edição local posterior ao aceite.

## 6. Custos, tokens e tempos

| Medida | Valor |
| --- | ---: |
| Teto autorizado | US$ 24.20 |
| Cobranças conciliadas registradas | US$ 0.00 — ausência de conciliação não significa custo zero |
| Reservas pendentes | US$ 24.20 |
| Dessas, incertas | US$ 24.20 |
| Disponível no ledger | US$ 0.00 |
| Estimativa produtiva parcial | US$ 10.227311 |
| Cobertura das estimativas | 29/29 chamadas produtivas |

As 42 reservas incluem 29 produtivas, nove reflexões e quatro recuperações. Não somar reservas à estimativa como se fossem cobrança. Estimativas capturadas podem incluir recuperação na mesma sessão; não têm faturamento completo separado de reflexões. Não liberar reservas com base na diferença entre US$ 24,20 e US$ 10,2273. Necessária conciliação com evidência do provedor.

| Tarefa | Qwen US$ | GLM US$ | Gemini US$ | DeepSeek US$ | Total US$ |
| --- | ---: | ---: | ---: | ---: | ---: |
| statistics | 3.3216 | 1.9263 | 0.7780 | 0.1340 | 6.1599 |
| dashboard | 1.8058 | 1.0646 | 1.1581 | 0.0389 | 4.0674 |

| Modelo | Entrada sem cache | Leitura de cache | Saída |
| --- | ---: | ---: | ---: |
| coder-a | 2466699 | 65939328 | 269545 |
| coder-b | 306142 | 33579776 | 248250 |
| judge-a | 1196495 | 7801435 | 74025 |
| judge-b | 551856 | 3087488 | 134733 |
| Total | 4521192 | 110408027 | 726553 |

Primeiro run: 18/11/2026 19:52:59. Último aceite: 27/11/2026 08:40:08. Intervalo corrido: 204h47min10s, incluindo dias entre retomadas. Soma de chamadas: 3h49min31s; não inclui toda a preparação/gates nem mede tempo humano. Tokens em cache são releituras acumuladas, não tamanho de um prompt.

A execução GLM cortada aos 30min teve 132 chamadas e 132 resultados de ferramentas, 120 mensagens e maior intervalo registrado de aproximadamente 2min08s. Estava ativa perto do corte, sem evidência de longa inatividade; isso não prova progresso útil contínuo. A política daquela execução era prazo total fixo. A nova telemetria/extensão foi implementada depois e não existe retroativamente nas chamadas desta tabela.

## 7. Atribuição das intervenções manuais

- **manual-A-ui-2026-11-24** (diagnostic-copy): Integração manual da saída do motor A ao dashboard em cópia separada. Fórmulas originais mantidas; métricas ausentes explícitas. Sem novo julgamento, aceite ou reset de correções.
- **manual-dashboard-B-tests-2026-11-26** (manual-test-recovery): Corrigidos dois parênteses extras; restaurados realDay, insightIndicators e fourteenDaysOfEntries da base aprovada; separados/restaurados testes de registro e conta salvos que foram perdidos/mesclados; teste da mesma instância verifica remoção da associação e preservação do retrato factual; comparação exige dois cartões, um por indicador. Nenhuma alteração no código de produção, motor ou tela. Aprovação dos bytes exatos dos testes aguarda comando explícito do operador.
- **manual-dashboard-B-insights-e2e-2026-11-26** (manual-e2e-coverage): Acrescentados três cenários E2E, executados em Chrome e Safari: dia inicial e registro/substituição/exclusão confirmada; histórico, detalhes, privacidade e gráficos com lacunas em 390/430px; perda de cobertura atualiza a mesma página sem reload. Fixtures sintéticas por UID anônimo de cada teste, restritas aos emuladores demo. Código de produção e motor não alterados. Trabalho manual do assistente, não atribuível ao GLM.
- **manual-post-accept-charts-2026-11-27** (post-accept-visual-fix): Ajuste manual após aceite de B: padding interno de 10 unidades, SVG com proporção preservada, altura maior e traço mais fino; ponto único centralizado; barras com área de valores separada e alturas proporcionais sem mínimo artificial. Capturas do componente real com fixtures sintéticas em 390/430px; círculos inteiros e circulares confirmados por DOM. Não modifica motor ou worktrees históricas.

A integração diagnóstica de A não é uma entrega original aprovada. Recuperação de testes e E2Es de B são ajuda manual, não mérito exclusivo do GLM. O ajuste de gráficos após aceite está no working tree e não foi comitado durante a geração deste relatório.

## 8. Problemas encontrados durante o caminho

O inventário contém **30 incidentes principais: 25 resolvidos e cinco abertos**, além de oito notas de validação resolvidas. Conserva IDs nas reincidências. A tabela inclui cada incidente; detalhes e evidências completas estão no [registro de problemas](../../../evaluations/3-insights/PROBLEMAS.md). As descrições são sínteses do histórico, não transcrições literais de mensagens.

| ID | Problema | Estado |
| --- | --- | --- |
| INC-3-001 | Execução produtiva entregue inicialmente só como simulação | Resolvido |
| INC-3-002 | Tarefas da etapa 3 pouco detalhadas | Resolvido |
| INC-3-003 | Link local node_modules incluído no commit | Resolvido |
| INC-3-004 | Instalação da aplicação com Node incompatível | Resolvido |
| INC-3-005 | nvm use sem .nvmrc no harness | Resolvido |
| INC-3-006 | Wrapper do Yarn continuava fixando Node do processo pai | Resolvido |
| INC-3-007 | Primeira chamada Qwen encerrou sem resposta textual utilizável | Resolvido |
| INC-3-008 | Ausência de indicadores de atividade e tempo acumulado no terminal | Resolvido |
| INC-3-009 | Implementação interrompida por duração com diagnóstico financeiro insuficiente | Aberto |
| INC-3-010 | Resume preservava arquivos sem contexto operacional da tentativa anterior | Resolvido |
| INC-3-011 | Implementador enfraqueceu assertions de testes durante correção | Aberto |
| INC-3-012 | Pipeline de shell mascarou falha de testes no resultado da ferramenta | Aberto |
| INC-3-013 | Bloqueio financeiro sem detalhar teto, reservas, saldo e estimativas | Resolvido |
| INC-3-014 | Candidato A do motor reprovado no gate de lint | Resolvido |
| INC-3-015 | Candidatos reprovados eram salvos sem retorno automático limitado para correção | Resolvido |
| INC-3-016 | Interrupção do worker impedia validar código parcial antes de outra inferência | Resolvido |
| INC-3-017 | Recorte do final do log ocultava a causa das falhas E2E no feedback | Resolvido |
| INC-3-018 | Dois E2Es Mobile Chrome falharam após criar indicadores | Aberto |
| INC-3-019 | Julgadores rejeitaram o motor do candidato A por falhas semânticas nos critérios | Aberto |
| INC-3-020 | Teste de reatividade de B cobre remontagem em vez de atualização do componente montado | Resolvido |
| INC-3-021 | Avaliação humana temporal sem carga demonstrativa de histórico | Resolvido |
| INC-3-022 | Feedback humano sem comando para correção e instruções de aceite prematuras | Resolvido |
| INC-3-023 | Julgador pago chamado apesar de gate reprovado na revisão humana | Resolvido |
| INC-3-024 | JSON malformado de julgamento concluído bloqueia a consolidação e arrisca repetir chamada paga | Resolvido |
| INC-3-025 | Workers solicitam centenas de milhares de tokens de saída e repetem erros 402 | Resolvido |
| INC-3-026 | Parcial de dashboard B com sintaxe inválida, fixtures perdidas e testes mesclados | Resolvido |
| INC-3-027 | Julgador explora repetidamente o repositório até atingir custo sem parecer | Resolvido |
| INC-3-028 | Julgamento truncado por length e continuação automática sem resposta final válida | Resolvido |
| INC-3-029 | Dashboard B sem E2Es específicos de insights apesar dos gates verdes | Resolvido |
| INC-3-030 | Mini gráficos com pontos cortados/distorcidos e espaço insuficiente para valores das barras | Resolvido |

### Reclamações operacionais e de uso registradas na conversa

| Relato ou dificuldade observada | Tratamento / limite atual |
| --- | --- |
| nvm ausente ou aplicação ainda rodando com Node 24 | .nvmrc e ambiente Node 22 do filho; wrapper Yarn corrigido (INC-3-004/005/006). |
| “Pouquíssimo feedback”, custo/tempo indistintos | Marcadores, modelo no ator, motivos separados, totais por bloco, linha vazia final; resumo periódico removido a pedido (INC-3-008/009/013). |
| Resume preservava código mas não o que faltava fazer | Checkpoint com contexto operacional e validação de parcial (INC-3-010/016). |
| Teto aumentado e execução ainda bloqueada por reservas | Separação de teto, estimativa, reservas e comando de aumento; conciliação real ainda pendente (INC-3-013). |
| Falhas de gate não encaminhadas para correção / risco de ciclo infinito | Duas rodadas compartilhadas por candidato, sem reset ilimitado (INC-3-015). |
| Insights não apareciam com dados de hoje | Seed de histórico fictício e diagnóstico separado de A (INC-3-021). |
| Seed com nomes “Demo · ...”, links/portas confusos, 3125 inacessível | Nomes simplificados, comandos e selos A/B no preview; 3125 é cópia diagnóstica, não entrega original. |
| Cartões técnicos, muitos números, textos difíceis | Revisão humana simplificou face e colocou detalhes opcionais; ressalvas minor históricas preservadas. |
| “Sem consenso” apesar de B elegível; 11 “achados” que eram elogios | Explicado neste relatório; normalização de parecer e mensagem terminal ainda pendente. |
| SVG com pontos cortados e elipses | Correção manual pós-aceite e capturas em 390/430px (INC-3-030). |
| Métricas faziam GLM parecer pior apesar de escolhido | Separadas taxas de encerramento, cortes externos, qualidade entregue e ajuda manual. |

### Pendências herdadas no fechamento

| ID | Interpretação e próximo tratamento |
| --- | --- |
| INC-3-009 | Prazo/diagnóstico melhorados, mas causas e efeitos da execução antiga não são resolvidos retroativamente; validar a política no piloto e conciliar custos. |
| INC-3-011 | A enfraqueceu testes; proteção detecta e bloqueia, mas o candidato rejeitado não foi corrigido/aprovado. |
| INC-3-012 | Pipeline pode mascarar falha; reforçar contratos de shell e evidências de exit code. |
| INC-3-018 | E2Es antigos de A falharam; A permanece rejeitado, não declarar reparado porque B passou. |
| INC-3-019 | Falhas semânticas do motor de A permanecem; preservar como resultado negativo do benchmark. |

INC-3-020 foi encerrado nesta revisão documental: os testes integrados posteriores cobrem alteração na mesma instância e E2E sem reload antes da asserção. O achado original continua no histórico. Incidentes de A abertos não bloqueiam o produto B aceito, mas impedem apresentar ambos como entregues.

### Notas de validação local

| ID | Nota | Estado |
| --- | --- | --- |
| VAL-3-001 | Erros de tipos e lint encontrados durante implementação | Resolvido |
| VAL-3-002 | Runner tsx bloqueado por IPC no sandbox | Resolvido |
| VAL-3-003 | Instalação de dependências sem rede no sandbox | Resolvido |
| VAL-3-004 | Tentativa de fixar Yarn prerelease pelo Corepack | Resolvido |
| VAL-3-005 | Fixture Git usava caminho temporário com alias diferente do caminho canônico | Resolvido |
| VAL-3-006 | Verificação preventiva da integração após múltiplos commits de correção | Resolvido |
| VAL-3-007 | Servidores locais existentes impediram iniciar outro conjunto de emuladores na verificação | Resolvido |
| VAL-3-008 | Encerramento do servidor diagnóstico repetia sinal após saída do filho | Resolvido |

## 9. Reflexões, retrospectiva e limites de evidência

Foram coletadas nove reflexões no mesmo contexto: cinco Qwen, duas Gemini e duas DeepSeek. Nenhuma reflexão GLM coletada. Permanecem armazenadas como observações, não como fatos verificados nem memória produtiva. O relatório não encontrou evidência de execução do stageAnalyst separado exigido no plano original. Este documento é uma síntese local do assistente, não uma retrospectiva gerada por esse papel.

Os julgamentos técnicos não substituíram revisão visual: aprovaram o dashboard antes do relato de pontos cortados. Mudanças de limites, prompts, recuperação, pacotes de evidências e ajuda manual ao longo do caminho tornam o ensaio exploratório. Não comparar a taxa bruta de chamadas como taxa de qualidade.

A software factory não foi comparada ao produto integrado neste fechamento. Nenhum deploy ou aceite em produção foi realizado por este relatório. O projeto entregue é a trilha unificada; o plano completo de arquitetura continua com pendências.

## 10. Ajustes priorizados para a próxima etapa

| Prioridade | Ajuste | Estado | Critério de validação |
| --- | --- | --- | --- |
| P0 | Separar armazenamento/ledger por stageId no runner, accept e consultas | Pendente | Nova etapa não lê nem escreve estado da etapa 3 |
| P0 | Conciliar cobranças e distinguir reservas de gastos | Pendente | Valor e evidência do provedor por chamada, sem liberação por estimativa |
| P0 | Congelar plano, contexto e versão antes do benchmark | Parcial: manifesto existente | Todos os candidatos usam a mesma base/protocolo; mudança gera outro ensaio |
| P0 | Decompor antes do run e preservar cobertura de requisitos | plan-check e bloqueio implementados; próximo plano pendente | Unidades independentes, 3–6 critérios e teste focado; integração preservada |
| P0 | Configurar GLM/Terra/Gemini com julgadores externos | Documentado; rotas novas pendentes | Catálogo, identidade, ferramentas e limites conferidos antes de pagamento |
| P1 | Extensão com progresso e telemetria por fase/ferramenta | Implementado; piloto pendente | Mais aprovações úteis até +15min sem ultrapassar orçamento |
| P1 | Capturar IDs e uso por requisição, inclusive auxiliares | Pendente | Reflexão/recuperação conciliáveis sem dupla contagem |
| P1 | Distinguir problema, evidência positiva e preferência no julgamento | Pendente | 11 elogios não aparecem como 11 defeitos; preferência nula não confunde elegibilidade |
| P1 | Verificação visual independente dos gates | Parcial/manual | Casos de círculo cortado, deformação, overflow e valores detectados em mobile |
| P1 | Saída de shell confiável e proteção de assertions | Proteção parcial; pipeline pendente | Falha de comando não vira sucesso por pipe; mudanças exatas auditáveis |
| P1 | Avaliação humana cega, ordem alternada e comparação justa | Pendente | Sem autoria exposta; ranking apenas em tarefas compartilhadas |
| P1 | Documentação/comandos gerados de estado atual | Parcial: orçamento e labels corrigidos | Sem valores antigos, porta errada ou instrução prematura de accept/run |
| P2 | Exportar relatório e dados por etapa de forma reprodutível | Snapshot manual entregue | Comando futuro regenera sem prompts/segredos nem inferência |
| P2 | Retrospectiva por agente separado e comparação com factory | Pendente | Artefatos e custos identificados; aprendizado apenas arquivado |


Matriz e dez teses detalhadas no [plano experimental](../../docs/experimentos-proxima-etapa.md). Prioridade de comparação: GLM versus codex-mid, Hydrogen/Neon em subconjunto comum e Argon/Carbon em âncoras difíceis com controle extra de custo. Qwen4/Kimi adiados. Não iniciar todos os testes de hipótese simultaneamente nem mudar executor/contexto/tamanho ao mesmo tempo.

## 11. Registro completo das chamadas

Uma linha por call.started; retomadas/repetições contam como novas chamadas. Reflexões/recuperações auxiliares não são 13 novas implementações; suas reservas estão no ledger.

| Call ID | Tarefa / papel | Alias | Encerramento | Duração | Estimativa US$ |
| --- | --- | --- | --- | --- | ---: |
| `d6533b08-06c9-4c34-9dbe-006d10cbbd28` | statistics / implementer | coder-a | resposta vazia | 0h00min48s | 0.010861 |
| `29c7e113-7bb6-479f-bdeb-2f9b8fa806ed` | statistics / implementer | coder-a | limite não distinguido | 0h24min06s | 0.183396 |
| `0c847f2b-2213-4180-ae05-36500e026685` | statistics / implementer | coder-a | limite não distinguido | 0h20min01s | 1.213567 |
| `bcd75c3d-9d8b-438e-9cf7-c31603da8d3b` | statistics / implementer | coder-a | limite de tempo | 0h20min02s | 0.919415 |
| `f426754f-f887-4956-a64e-c3b2ffbc9e60` | statistics / implementer | coder-a | limite de tempo | 0h30min00s | 0.304444 |
| `ac690850-5669-4ad3-93ab-b31bc428b607` | statistics / implementer | coder-a | resposta vazia | 0h08min11s | 0.095979 |
| `d9df2251-c6d3-4b00-b162-38bcd658ec70` | statistics / implementer | coder-a | concluída | 0h13min19s | 0.250147 |
| `524f94fb-ad05-4a9b-96ac-a9aeee2ca8c3` | statistics / implementer | coder-a | concluída | 0h03min52s | 0.092997 |
| `3365cfe1-0f42-4a3d-ba8e-64c3a9742cec` | statistics / implementer | coder-a | limite de custo | 0h07min32s | 0.250772 |
| `c385c932-f237-461b-9cea-75c441e1b9c0` | statistics / implementer | coder-b | limite de tempo | 0h30min00s | 1.668461 |
| `d327c89d-f942-4450-8f00-e98ab37783a4` | statistics / judge | judge-a | concluída | 0h02min59s | 0.251489 |
| `56becb79-3edf-4cbd-bf9c-d75172a7216a` | statistics / judge | judge-b | concluída | 0h05min10s | 0.062894 |
| `6dd90dba-18ea-4a82-ac88-9f9b8da3108d` | statistics / human-revision | coder-b | limite de custo | 0h07min46s | 0.257856 |
| `3d961c9e-cdd6-4523-8709-797d6aea04a6` | statistics / judge | judge-a | limite de custo | 0h02min13s | 0.409307 |
| `da222309-2a03-4e04-8280-e90b9b784211` | statistics / judge | judge-a | concluída | 0h01min54s | 0.117229 |
| `0388aca7-9c85-4e14-9d46-bfdeb30d4adc` | statistics / judge | judge-b | concluída | 0h05min50s | 0.071076 |
| `2ef6e945-18c4-4534-95cf-24e934397c63` | dashboard / implementer | coder-a | limite de custo | 0h20min20s | 1.506106 |
| `90a6b0a0-ddd4-4890-b2ca-6f9c0497996d` | dashboard / implementer | coder-a | concluída | 0h01min04s | 0.047191 |
| `3ce6fcc7-dde3-4857-83b9-bbc548db1bed` | dashboard / implementer | coder-a | limite de custo | 0h06min08s | 0.252518 |
| `8f17ee9c-879e-4f56-a924-c50f4100b478` | dashboard / implementer | coder-b | provedor 402 | 0h00min01s | 0.000000 |
| `c3e9fc1a-e46f-4370-977a-9f47fb8cbe4a` | dashboard / implementer | coder-b | provedor 402 | 0h09min53s | 1.064641 |
| `143367dd-6d03-4cec-b6eb-e85c85719e86` | dashboard / implementer | coder-b | provedor 402 | 0h00min01s | 0.000000 |
| `825530ef-401c-4a8e-b107-fa488f88b3d1` | dashboard / implementer | coder-b | provedor 402 | 0h00min01s | 0.000000 |
| `d74dc709-e2ee-46b3-9406-e852d24de27d` | dashboard / judge | judge-a | limite de custo | 0h02min13s | 0.402634 |
| `b1a52a44-1675-4328-9264-49076ef7f8f6` | dashboard / judge | judge-a | limite de custo | 0h03min30s | 0.410531 |
| `fee3fd10-a5af-4739-b550-6a95cc5177f5` | dashboard / judge | judge-a | saída length | 0h01min48s | 0.252474 |
| `6011eae4-d599-4cff-a2d9-b9397da81736` | dashboard / judge | judge-a | concluída | 0h00min05s | 0.092416 |
| `6aaaf324-b11a-421d-abbe-2dc74080374c` | dashboard / judge | judge-b | saída length | 0h00min33s | 0.021545 |
| `a021fc17-47ff-4ff6-9f56-28025cc39d43` | dashboard / judge | judge-b | concluída | 0h00min12s | 0.017367 |

## 12. Fontes, reprodutibilidade e próximos comandos

- [Snapshot JSON deste relatório](dados.json): métricas, chamadas, aceites, julgamentos, incidentes e hashes das fontes; sem prompts, credenciais ou erros crus do provedor.
- [Plano da etapa](../../plan.json), [configuração](../../harness.config.json), [avaliação statistics](../../avaliacao-statistics.md) e [avaliação dashboard](../../avaliacao-dashboard.md).
- [Intervenções manuais](../../../evaluations/3-insights/manual-interventions.json), [feedback histórico](../../../evaluations/3-insights/human-feedback.json) e [capturas de gráficos](../../../evaluations/3-insights/screenshots/chart-fix/todos-430.jpg).
- [Eventos originais](../../.harness/runs/3-insights/events.jsonl) e artefatos em `.harness/runs/3-insights/calls/<callId>/`; podem estar ignorados pelo Git e existir apenas nesta máquina. Snapshot não substitui backup dos transcripts.
- Referências de formato: [relatório Claude etapa 2](../../../harness-claude/checkpoints/etapa-2/RELATORIO.md), [relatório Codex](../../../harness-codex/.harness/runs/run-mvnyl7vo-04a32244/final-report.md) e seu work-attribution-2-registro.md.

Nenhuma nova execução é necessária para gerar/ler este relatório. **Não executar resume nem accept novamente na etapa 3.** Antes do próximo run, salvar as mudanças, selecionar o branch, separar stageId, revisar plano/rotas e autorizar orçamento. Este relatório não fez commit nem mudou de branch.

