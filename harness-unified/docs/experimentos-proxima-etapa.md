# Experimentos e decisões para a próxima etapa

Data: 27/11/2026. Estado: decisões registradas; nenhuma nova etapa ou inferência iniciada.

Relacionados: [arquitetura](../../spec/spec-architecture-harness-unified.md), [README](../README.md), [incidentes da etapa 3](../../evaluations/3-insights/PROBLEMAS.md), [avaliação do dashboard](../avaliacao-dashboard.md).

## Decisões autorizadas

1. Priorizar GLM 5.3 versus codex-mid (GPT-6.1 Terra), incluindo Gemini 4 Hydrogen, Neon, Argon e Carbon na comparação. Qwen4 e Kimi ficam para depois.
2. Preservar planos, revisões, julgamentos, custos e aceites da etapa 3. O plano operacional atual tem duas tarefas concluídas; não será redividido retroativamente.
3. Preparar a decomposição antes de iniciar a próxima execução. Planejador pode propor subtarefas; controlador e humano revisam o plano, fontes e validações antes de congelar o protocolo. `run` não inventa subtarefas nem muda o tamanho para um candidato.
4. Até 15 minutos extras em três blocos de cinco minutos na implementação primária com atividade e sinais recentes de progresso. Não aumenta custo autorizado. Correções, revisão humana, julgamentos e auxiliares continuam com seus prazos fixos.
5. Julgadores devem ter aliases e famílias diferentes de todos os implementadores/fallbacks da comparação. Dois aliases Google continuam sendo a mesma família. Fornecedores conhecidos também são inferidos do modelId para impedir que outro rótulo family disfarce a mesma família. Usar identificadores canônicos no campo family.
6. Registrar intervenção manual como intervenção, sem atribuí-la ao implementador. Respostas de reflexão continuam somente arquivadas, fora dos prompts produtivos.
7. Esta decisão não aumenta orçamento, não cria branch, não inicia modelos e não altera a matriz operacional encerrada da etapa 3.

## Matriz de comparação, com controle de custo

| Grupo | Modelos | Trabalho comum proposto |
| --- | --- | --- |
| Duelo principal | GLM 5.3 e GPT-6.1 Terra | 6–8 tarefas iguais, distribuídas entre lógica, interface e integração |
| Desafiantes de execução | Hydrogen e Neon | Subconjunto comum de 3–4 tarefas do duelo principal |
| Modelos caros | Argon e Carbon | 2 tarefas-âncora difíceis, também feitas pelos quatro modelos anteriores |
| Julgadores externos | DeepSeek 1017 e um Claude/Haiku, sujeitos à disponibilidade e definição de rotas | Pacote de evidências idêntico; família independente dos implementadores |

Quantidades são desenho inicial, não autorização de gastos. Comparar modelos apenas nas tarefas comuns. Não somar vitórias em conjuntos de dificuldade diferente como se fossem um ranking único. Repetir algumas tarefas para medir variabilidade; uma etapa pequena não produz superioridade estatística definitiva.

Argon/Carbon não devem instalar dependências, executar manutenção do ambiente, reformatar relatórios ou explorar logs inteiros. Controlador executa gates e prepara evidências limitadas. Uma tentativa inicial e correções limitadas; sem loop ilimitado. Raciocínio, máximo de saída e reserva por chamada devem ser explícitos e conferidos no catálogo antes do uso. Reserva e prazo não são previsão de consumo.

Para comparar modelos, manter executor, ferramentas, contexto, branch-base, dados e política iguais quando a API permitir. Se Terra usar CLI Codex e GLM usar Pi, registrar uma comparação de sistemas completos, não de modelos isolados. O suporte da rota Terra no Pi ainda precisa de preflight local e validação antes do experimento.

Avaliação humana e julgamentos devem ocultar autoria e alternar ordem. O relatório distingue entrega autônoma, parcial aproveitado, correção por modelo e complemento manual.

## Divisão das tarefas

Momento: planejamento anterior à execução. Se já há uma lista da próxima etapa, revisar essa lista antes de congelar o manifesto. Não há especificação nem novo plan.json da próxima etapa criado neste ajuste.

Cada unidade deve ter: um comportamento observável, entradas/dependências, limites de escopo, 3–6 critérios objetivos e uma validação focada. Número de arquivos/linhas e estimativa de minutos são sinais, não prova de tamanho. Distribuir todos os critérios da tarefa original entre subtarefas rastreáveis e manter uma tarefa de integração, sem perder requisitos.

`yarn harness plan-check` fornece uma heurística local: mais de seis critérios exige decompor antes de um ensaio novo; menos de três pede revisão de agrupamento. Critérios entre três e seis ainda exigem julgamento humano sobre limites semânticos. Não esconder critérios em frases gigantes para passar na checagem. `run` bloqueia tarefa nova acima de seis critérios antes de chamadas pagas; ensaios já iniciados não são redivididos.

Exemplo: “dashboard inteiro” vira estados/integração, cartão e privacidade, gráficos, e E2Es de integração. “Gráfico de tendência com dados reais, lacunas e marcadores inteiros” pode ser uma unidade. Trocar uma cor isolada pode ser agrupado com acabamento visual.

Calibrar pelo tempo até validação aprovada, taxa de extensão e intervenção humana. Meta inicial de 10–15 minutos é uma hipótese; não uma promessa de duração nem corte automático nesse prazo.

## Tempo e telemetria implementados

Política v1 em `src/execution-timing.ts`: prazo normal da rota (atualmente 30min para implementadores); +5min por verificação até +15min. Para uma rota de 30min, absoluto de 45min. Sem extensão em execução com limits de correção/revisão ou em papel diferente de implementer.

A extensão exige evento significativo nos últimos 120s e mutação distinta bem-sucedida ou validação distinta bem-sucedida nos últimos 300s, durante a fase primary. Leitura e streaming isolados não bastam. Assinaturas repetidas não renovam progresso. A classificação é heurística: saída nova de teste e edição distinta podem ainda representar trabalho inútil. O teto absoluto limita esse risco. Uma ferramenta longa sem progresso recente pode ser interrompida; não foi implementado um detector semântico infalível de travamento.

Não há corte precoce por inatividade nesta versão: inatividade impede extensão ao chegar no prazo. Sem aumento de custo, reserva ou max_tokens. O primeiro motivo de interrupção, custo ou tempo, permanece preservado.

Cada chamada nova salva timing.json e evento call.timing, com relógio monotônico:

- fases setup, primary, recovery e reflection, quando presentes;
- duração e tempo até primeiro evento do SDK por requisição Pi, motivo final e intervalos incompletos;
- ferramentas individuais, duração, erro, sobreposição e pendências;
- tempo de ferramentas somado e união dos intervalos (parede), p50/p95;
- intervalo p95/máximo entre eventos, tempo sem evento ao encerrar;
- prazo normal/efetivo, extensões e condições da última decisão;
- duração dos gates em gates.json/eventos.

Primeiro evento do SDK não é necessariamente o primeiro token recebido na rede. Não separar tempo interno de raciocínio/geração sem dados do provedor. CLI Codex fornece tempo total/fases/ferramentas reconhecidas, mas não a mesma decomposição por requisição de inferência do Pi. Instalação/NVM anteriores ao worker ainda não têm spans próprios. Métricas não são retroativas e não entram nos prompts produtivos. Manifestos novos incluem versão da política de tempo; manifesto antigo não é silenciosamente reescrito para absorver mudança de política.

## Teses a validar

| ID | Tese | Desenho | Medidas | Prioridade |
| --- | --- | --- | --- | --- |
| T01 | Terra entrega melhor custo/qualidade que GLM | Mesmas tarefas/base/ferramentas, autoria oculta | Aprovação inicial/final, custo por entrega, preferência humana, intervenção | Próxima |
| T02 | Hydrogen/Neon competem com os implementadores principais | Mesmas tarefas-âncora | Qualidade, tempo, ferramentas, tokens e custo | Próxima |
| T03 | Extensão com progresso reduz interrupções úteis | Mesma política para todos; comparar observações e piloto fixo separado | Aprovações durante extensão, custo/minutos adicionais, atividade sem avanço | Próxima |
| T04 | Decomposição moderada reduz retrabalho | Lotes equivalentes com granularidade registrada | Custo integrado, qualidade, requisitos perdidos, tempo e extensões | Próxima |
| T05 | Carbon/Argon justificam custo em casos difíceis | Âncoras iguais; sem atribuir ranking de tarefas fáceis que não executaram | Defeitos graves evitados e custo incremental por ganho | Piloto limitado |
| T06 | Revisão visual acrescenta valor à técnica | Mesma entrega com/sem screenshots/navegação | Falhas visuais válidas, falsos positivos, preferência humana | Próxima se orçamento permitir |
| T07 | Julgadores de famílias distintas são complementares | Revisores independentes, autoria oculta, ordem alternada | Problemas únicos confirmados, sobreposição, severidade e custo | Próxima |
| T08 | Nível baixo de raciocínio economiza sem perder qualidade | Um modelo, duas configurações, tarefa/contexto iguais | Aprovação, custo, saída cortada e duração | Depois do piloto principal |
| T09 | Plano forte ajuda executor barato | Mesmo executor com/sem plano compartilhado de outro modelo | Qualidade e custo de planejamento + execução | Posterior |
| T10 | Contexto focado supera contexto integral | Mesma tarefa com pacotes de contexto controlados | Omissões, releituras, cache e custo até aprovação | Posterior |

Não mudar modelo, contexto, executor e granularidade simultaneamente para explicar um efeito. Registrar hipótese, variantes, tarefas, métrica principal, critério de decisão e interrupções externas antes de rodar. Usar defeitos conhecidos em cópias isoladas para calibrar revisores; concordância entre modelos não prova acerto. Não contar comentários positivos classificados minor como defeitos.

## Preços e custos

Referências consultadas em 27/11: [Google](https://aistudio.google.com/docs/pricing), [Claude](https://claude.com/pricing), [Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra).

Reprecificação mecânica do volume da etapa 3 (4.521.192 entrada sem cache, 110.408.027 cache, 726.553 saída), preservando cache, sem ferramentas/armazenamento/novas gravações. Não prevê eficiência de modelos, consumo futuro ou tarifa do OpenRouter.

| Modelo | Entrada/cache/saída por milhão US$ | Total mecânico US$ |
| --- | --- | --- |
| Gemini 3.1 Flash-Lite | 0,25 / 0,025 / 1,50 | 4,98 |
| Gemini 3.5 Flash-Lite | 0,30 / 0,03 / 2,50 | 6,48 |
| Gemini 3.8 Flash, até 31/12 | 0,75 / 0,075 / 3,75 | 14,40 |
| Hydrogen | 1,50 / 0,075 / 7,50 | 20,51 |
| Neon | 3 / 0,15 / 15 | 41,02 |
| Argon/Carbon até 30/11 | 2 / 0,10 / 10 | 27,35 |
| Argon/Carbon desde 01/12 | 4 / 0,20 / 20 | 54,70 |
| Terra, tarifa base | 1 / 0,05 / 5 | 13,67 |
| Opus 5.5 | 4 / 0,20 / 20 | 54,70 |
| Haiku 5.5, até/acima 100k por prompt | Duas faixas | 1,92–9,60 |

Conferir preços novamente ao preparar a etapa; Argon/Carbon têm mudança já anunciada para 01/12. Terra tem sobretaxa de contexto longo; Haiku tem limiar por requisição. Separar cobranças conciliadas, reservas incertas e estimativas. Falhas externas ficam fora da taxa de falha atribuída ao modelo, mas seu custo real permanece no relatório. Timeout é resultado censurado com atividade/progresso informados, não aprovação e não prova automática de incompetência.

## Checklist antes da próxima etapa

- [x] Registrar decisões e teses; ligar os documentos.
- [x] Implementar extensão limitada e telemetria local; validar sem inferência paga.
- [x] Tornar a regra de família dos julgadores obrigatória no schema.
- [x] Acrescentar checagem local de tamanho e bloqueio de tarefas novas grandes.
- [ ] Tiago selecionar/criar o branch da próxima etapa.
- [ ] Identificar especificação e revisar/decompor o próximo plano; rastrear cobertura de critérios.
- [ ] Remover a fixação atual de 3-insights do armazenamento no runner/accept/status antes de executar outro stageId; separar o ledger e o histórico da próxima etapa.
- [ ] Definir tarefas-âncora e protocolos separados para modelos e sistemas completos.
- [ ] Confirmar catálogo, acesso, recursos e preços das seis rotas; não inferir disponibilidade por anúncio.
- [ ] Configurar julgadores externos (DeepSeek/Claude são candidatos), reservas e limites de saída/raciocínio.
- [ ] Autorizar orçamento TOTAL antes de executar; nenhuma autorização de valor novo neste documento.
- [ ] Fazer piloto pequeno iniciado pelo operador, calibrar tamanho/tempo e congelar protocolo.
- [ ] Rodar matriz, revisão humana cega e relatório com incerteza e intervenção manual.

Não dar resume na etapa 3 para iniciar esta comparação. Suas duas tarefas já foram aceitas. O próximo run só fará sentido depois do novo plano, configuração, branch e orçamento.

## Verificação deste bloco

91 testes passaram; TypeScript, ESLint e build aprovados. Extensões, sobreposição de ferramentas, fases, famílias, tarefa grande e subprocesso com prazo renovado verificados localmente. Nenhuma inferência paga. A política ainda precisa ser observada no próximo piloto real, sem prometer ganho de qualidade ou prazo.
