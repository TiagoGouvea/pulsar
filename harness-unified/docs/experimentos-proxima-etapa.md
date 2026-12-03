# Experimentos e decisões para a próxima etapa

Atualizado: 28/11/2026. Estado: plano operacional e orçamento do piloto preparados; nenhuma inferência da próxima etapa iniciada.

Relacionados: [arquitetura](../../spec/spec-architecture-harness-unified.md), [README](../README.md), [incidentes da etapa 3](../../evaluations/3-insights/PROBLEMAS.md), [avaliação do dashboard](../avaliacao-dashboard.md).

## Decisões autorizadas

1. Priorizar GLM 5.3 versus codex-mid (GPT-6.1 Terra), incluindo Gemini 4 Hydrogen, Neon, Argon e Carbon na comparação. Qwen4 e Kimi ficam para depois.
2. Preservar planos, revisões, julgamentos, custos e aceites da etapa 3. O plano arquivado da etapa 3 tem duas tarefas concluídas; não será redividido retroativamente.
3. Preparar a decomposição antes de iniciar a próxima execução. Planejador pode propor subtarefas; controlador e humano revisam o plano, fontes e validações antes de congelar o protocolo. `run` não inventa subtarefas nem muda o tamanho para um candidato.
4. Até 15 minutos extras em três blocos de cinco minutos na implementação primária com atividade e sinais recentes de progresso. Não aumenta custo autorizado. Correções, revisão humana, julgamentos e auxiliares continuam com seus prazos fixos.
5. Julgadores devem ter aliases e famílias diferentes de todos os implementadores/fallbacks da comparação. Dois aliases Google continuam sendo a mesma família. Fornecedores conhecidos também são inferidos do modelId para impedir que outro rótulo family disfarce a mesma família. Usar identificadores canônicos no campo family.
6. Registrar intervenção manual como intervenção, sem atribuí-la ao implementador. Respostas de reflexão continuam somente arquivadas, fora dos prompts produtivos.
7. Em 28/11, Tiago autorizou US$ 5 para o piloto de duas tarefas da etapa 4 e confirmou API/Pi para os implementadores. A autorização está em [budget.json](../stages/4-curadoria/budget.json). Inclui implementações, julgamentos, reflexões, recuperações e correções do piloto; não é US$ 5 por modelo ou tarefa. Não autoriza gastos adicionais para concluir as oito tarefas nem os pilotos Gemini. Nenhum branch ou modelo foi iniciado e a matriz operacional encerrada da etapa 3 permanece preservada.

## Rotas API/Pi e orçamento autorizado

As duas opções verificadas para o Terra são OpenAI direta (`openai` / `gpt-6.1-terra`, `OPENAI_API_KEY`) e OpenRouter (`openrouter` / `openai/gpt-6.1-terra`, `OPENROUTER_API_KEY`). Rota escolhida pelo Tiago: OpenAI direta, mantendo o mesmo executor Pi, ferramentas e política para GLM e Terra. Terra usa esforço medium; GLM usa high, registrados na configuração e no protocolo. Não alternar automaticamente provedores durante o ensaio.

Consultas somente de leitura em 28/11 confirmaram autenticação OpenAI e listagem do Terra, autenticação OpenRouter e disponibilidade dos quatro modelos no catálogo da chave, além de autenticação Anthropic e listagem do Haiku 5.5. Isso não substitui uma geração real no piloto. O suplemento local de catálogo agora registra Terra por OpenAI Responses, com tarifas e faixas de contexto explícitas; validar payload sem rede e realizar a primeira geração somente no run iniciado pelo operador.

Os julgadores definidos para o piloto são DeepSeek V4.1 Flash 1017 e Claude Haiku 5.5, de famílias externas aos dois implementadores. Rota configurada para ambos: OpenRouter. Credenciais já presentes; não copiar chaves para os arquivos do experimento.

O limite autorizado é US$ 5 **no total**, com pausa após as duas tarefas para avaliar custo e qualidade. O teto está ativo em `harness.config.json` e sua autorização em [budget.json](../stages/4-curadoria/budget.json). Plano, runner, accept, status, costs e aprovação de testes usam a etapa ativa; a allowlist bloqueia as seis tarefas seguintes. A etapa 3 conserva os registros originais e a configuração/plano arquivados em `stages/3-insights/`. Consulte o [guia operacional da etapa 4](etapa-4-curadoria.md) antes de rodar. Nenhum limite de provedor foi alterado.

Referências das rotas: [OpenAI](https://developers.openai.com/api/docs/models/gpt-6.1-terra), [OpenRouter](https://openrouter.ai/openai/gpt-6.1-terra). Ambas exibem tarifa base de US$ 1 / US$ 0,05 / US$ 5 por milhão de tokens de entrada / leitura de cache / saída; considerar faixas de contexto e demais condições antes de congelar o protocolo.

## Matriz de comparação, com controle de custo

| Grupo | Modelos | Trabalho comum proposto |
| --- | --- | --- |
| Duelo principal | GLM 5.3 e GPT-6.1 Terra, ambos API/Pi | 8 tarefas iguais de curadoria; começar com piloto de 2 tarefas |
| Desafiantes de execução | Hydrogen e Neon | Subconjunto comum de 3–4 tarefas do duelo principal |
| Modelos caros | Argon e Carbon | 2 tarefas-âncora difíceis, também feitas pelos quatro modelos anteriores |
| Julgadores externos | DeepSeek 1017 e Claude Haiku 5.5 | Pacote de evidências idêntico; família independente dos implementadores |

Quantidades são desenho inicial, não autorização de gastos. Comparar modelos apenas nas tarefas comuns. Não somar vitórias em conjuntos de dificuldade diferente como se fossem um ranking único. Repetir algumas tarefas para medir variabilidade; uma etapa pequena não produz superioridade estatística definitiva.

Argon/Carbon não devem instalar dependências, executar manutenção do ambiente, reformatar relatórios ou explorar logs inteiros. Controlador executa gates e prepara evidências limitadas. Uma tentativa inicial e correções limitadas; sem loop ilimitado. Raciocínio, máximo de saída e reserva por chamada devem ser explícitos e conferidos no catálogo antes do uso. Reserva e prazo não são previsão de consumo.

Para comparar modelos, manter executor, ferramentas, contexto, branch-base, dados e política iguais quando a API permitir. Se Terra usar CLI Codex e GLM usar Pi, registrar uma comparação de sistemas completos, não de modelos isolados. A rota direta Terra está registrada no Pi; o preflight local e o teste de payload não substituem a primeira geração real do piloto.

Avaliação humana e julgamentos devem ocultar autoria e alternar ordem. O relatório distingue entrega autônoma, parcial aproveitado, correção por modelo e complemento manual.

## Divisão das tarefas

Momento: planejamento anterior à execução. Se já há uma lista da próxima etapa, revisar essa lista antes de congelar o manifesto. A especificação está em [etapa-4-curadoria.md](etapa-4-curadoria.md) e o `plan.json` ativo contém as oito tarefas aprovadas, com fontes fixadas por hash.

Divisão em oito tarefas aprovada pelo Tiago:

| Nº | Tarefa | Entrega |
| --- | --- | --- |
| 1 | Persistência e segurança | Reações e conclusões por usuário, com isolamento por UID |
| 2 | Like e snapshot | Texto, métricas, amostra, janela e data imutáveis |
| 3 | Dislike | Ocultar a versão rejeitada, inclusive após recarga |
| 4 | Deduplicação | Evitar duplicações e reapresentar hipótese rejeitada somente com evidência nova material |
| 5 | Timeline | Listar conclusões salvas em ordem cronológica |
| 6 | Detalhes históricos | Abrir a análise preservada após mudanças nos registros |
| 7 | Privacidade e estados | Siglas, carregamento, vazio e erros de persistência |
| 8 | Integração e testes | Fluxo dashboard → reação → timeline, recarga e isolamento entre contas |

Dependências e cinco critérios por tarefa constam no plano. O piloto contém persistência/segurança e like/snapshot, sequenciais, com aceite humano entre elas. Os modelos trabalham sobre a mesma base; os manifestos serão congelados no primeiro run de cada tarefa.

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
- [x] Branch selecionado pelo Tiago: `codex/4-curadoria`.
- [x] Especificação e plano de oito tarefas; cobertura de REQ-4-001 e cinco critérios por tarefa.
- [x] Armazenamento por etapa no runner/accept/status/costs/aprovação; configuração e plano anteriores arquivados.
- [ ] Definir tarefas-âncora e protocolos separados para modelos e sistemas completos.
- [ ] Confirmar catálogo, acesso, recursos e preços das seis rotas; não inferir disponibilidade por anúncio.
- [x] Configurar DeepSeek 1017 e Haiku 5.5 como julgadores, reservas e limites de saída/raciocínio.
- [x] Autorizar teto TOTAL do piloto de duas tarefas: US$ 5, em 28/11/2026.
- [x] Aplicar US$ 5 à configuração operacional da etapa 4 e bloquear execução fora do piloto.
- [ ] Estimar e autorizar eventual orçamento adicional após medir o piloto; as outras seis tarefas e Gemini ainda não têm verba adicional autorizada.
- [ ] Fazer piloto pequeno iniciado pelo operador, calibrar tamanho/tempo e congelar protocolo.
- [ ] Rodar matriz, revisão humana cega e relatório com incerteza e intervenção manual.

Não dar resume na etapa 3 para iniciar esta comparação. Suas duas tarefas já foram aceitas. Para o piloto preparado, seguir os comandos do guia operacional: preflight e run curation-storage. Não dar resume em tarefas da etapa 3.

## Verificação deste bloco

Na preparação inicial passaram 91 testes. Na preparação operacional da etapa 4 passaram 97 testes; TypeScript, ESLint e build aprovados. Extensões, sobreposição de ferramentas, fases, famílias, tarefa grande e subprocesso com prazo renovado verificados localmente. Nenhuma inferência paga. A política ainda precisa ser observada no próximo piloto real, sem prometer ganho de qualidade ou prazo.


## Instrumentação de performance

Usar o [contrato de campos e objetivos de medição](performance.md) para comparar GLM, Codex-mid e julgadores. Separar vazão de tokens, esforço de raciocínio, ferramentas e tempo até aprovação. Comparações de gateway exigem o mesmo modelo nas duas rotas; o log sozinho não isola esse efeito. Novos registros preservam provedor desconhecido como `null`.
