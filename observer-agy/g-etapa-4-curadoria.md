# Relatório da Etapa 4 (`4-curadoria`): Benchmark Completo de Modelos, Custos, Acertos, Papéis e Aprendizados

Este documento consolida a auditoria e o benchmark do **Observador** sobre a **Etapa 4 (`4-curadoria` — Persistência de Snapshots, Like, Dislike, Deduplicação por Evidência Nova Material, Timeline de Conclusões Salvas, Histórico Fiel, Privacidade e Integração)** executada no **`harness-unified`**, cruzando a [`retrospectiva-harness-etapa-4-curadoria.md`](../harness-unified/retrospectiva-harness-etapa-4-curadoria.md), os 34 incidentes de [`evaluations/4-curadoria/PROBLEMAS.md`](../evaluations/4-curadoria/PROBLEMAS.md) e a extração direta das **89 chamadas** registradas em `.harness/runs/4-curadoria/`.

---

## 1. Resumo Executivo da Etapa 4 (`4-curadoria`)

Na Etapa 4, a especificação foi decomposta em **8 tarefas focadas** (com pesos e limites por tarefa), disputadas em duelo A/B por **`GLM-5.3` (Candidato A via OpenRouter)** e **`GPT-6.1 Terra` (Candidato B via API direta OpenAI)**, com julgamento independente em pacote fechado (sem tools) e matriz de ADRs por **`DeepSeek V4.1 Flash 1017` (`judge-a`)** e **`Claude Haiku 5.5` (`judge-b`)**.

* **Entregas:** **8 de 8 tarefas aceitas e integradas** na aplicação `pulsar-unified/`.
* **Placar do Duelo A/B de Implementadores:** **Empate exato de 4 × 4!**
  * **Candidato A (`GLM-5.3`) venceu 4 tarefas:** `curation-storage`, `curation-timeline`, `curation-history` e `curation-integration`.
  * **Candidato B (`GPT-6.1 Terra`) venceu 4 tarefas:** `curation-like`, `curation-dislike`, `curation-dedup` e `curation-privacy`.
* **Volume Total de Chamadas:** **89 chamadas ao SDK Pi** (74 concluídas e 15 interrompidas por limites de custo/tempo/401/402).
* **Custo Real Estimado pelo SDK (todas as 89 chamadas):**
  * **Custo Produtivo (Implementação + Revisão Humana + Julgamentos):** **US$ 14,9102**
  * **Custo de Reflexões Experimentais pós-turno:** **US$ 2,0552**
  * **Custo Total de Inferência da Etapa 4:** **US$ 16,9654** *(média de **US$ 1,86 produtivo por tarefa entregue**, ou **US$ 2,12 c/ reflexões**)*
  * *Nota sobre o teto de US$ 28,51:* O teto de reservas precisou subir de US$ 5,00 para US$ 28,51 ao longo de 13 ajustes porque cada tarefa reservava preventivamente ~US$ 3,90 (2 a 3x mais que o gasto real de US$ 1,05 a US$ 3,13) e as chamadas da API direta da OpenAI (`gpt-6.1-terra`) não conciliavam automaticamente por chamada.

---

## 2. Benchmark Geral dos Modelos na Etapa 4 (As 89 Chamadas)

A tabela abaixo consolida **100% das 89 chamadas** extraídas diretamente dos arquivos `calls/<callId>/result.json` e `usage.jsonl` da Etapa 4 (incluindo chamadas interrompidas por limite de custo/tempo que consumiram tokens):

| Papel | Alias | Modelo (`Provedor`) | Chamadas (Concluídas / Total) | Taxa de Conclusão s/ Corte | Duração Total | Tools Usadas | Tokens Entrada (s/ cache) | Tokens Cache (`cacheRead`) | Tokens `cacheWrite` | Tokens Saída | Custo Produtivo (USD) | Custo Reflexão (USD) | Custo Total (USD) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Implementador A** | `coder-a` | **`z-ai/glm-5.3`** (OpenRouter) | 11 / 21 | 52,4% | 181,8 min | 1.151 | 1.722.039 | 70.092.172 | 0 | 740.675 | **US$ 5,9867** | US$ 0,0695 | **US$ 6,0562** |
| **Revisão Humana A** | `coder-a` | **`z-ai/glm-5.3`** (OpenRouter) | 0 / 1 | 0,0% | 7,4 min | 50 | 220.975 | 2.026.432 | 0 | 68.337 | **US$ 0,2507** | US$ 0,0000 | **US$ 0,2507** |
| **Implementador B** | `coder-b` | **`gpt-6.1-terra`** (OpenAI Direta) | 16 / 18 | **88,9%** | 109,1 min | 822 | 1.344 | 27.050.048 | 1.401.875 | 173.372 | **US$ 3,9731** | US$ 1,5836 | **US$ 5,5567** |
| **Revisão Humana B** | `coder-b` | **`gpt-6.1-terra`** (OpenAI Direta) | 2 / 3 | 66,7% | 15,9 min | 137 | 213 | 3.811.093 | 235.836 | 22.682 | **US$ 0,5990** | US$ 0,1937 | **US$ 0,7927** |
| **Julgador A** | `judge-a` | **`deepseek-v4.1-flash-1017`** (OR) | **23 / 23** | **100,0%** | **7,9 min** | 0 | 3.545.739 | 0 | 0 | 34.187 | **US$ 0,5524** | US$ 0,0538 | **US$ 0,6062** |
| **Julgador B** | `judge-b` | **`claude-haiku-5.5`** (OR) | 22 / 23* | 95,7%* | **5,7 min** | 0 | 92 | 0 | 5.504.575 | 43.195 | **US$ 3,5484** | US$ 0,1545 | **US$ 3,7029** |
| **Total Etapa 4** | — | **4 modelos** | **74 / 89** | **83,1%** | **327,8 min (5h28m)** | **2.160** | **5.490.402** | **102.979.745** | **7.142.286** | **1.082.448** | **US$ 14,9103** | **US$ 2,0551** | **US$ 16,9654** |

*\*Nota sobre o Haiku (`judge-b`):* Das 22 chamadas concluídas pelo Haiku, **7 ultrapassaram o teto individual de US$ 0,20 do julgador** e precisaram ser salvas pela regra `retainedAfterCostLimit` para não desperdiçar o parecer já pago.

---

## 3. Análise Profunda por Papel e Modelo

### 3.1 Duelo de Implementadores: `GLM-5.3` (A) vs. `GPT-6.1 Terra` (B)

Este foi o primeiro duelo controlado de 8 tarefas completas entre os dois melhores implementadores das etapas anteriores. O resultado (**4 × 4 em tarefas escolhidas**) revelou **perfis opostos e altamente complementares**:

| Critério de Comparação | Candidato A — `z-ai/glm-5.3` | Candidato B — `gpt-6.1-terra` (`codex-mid`) | Quem Venceu? |
| :--- | :--- | :--- | :--- |
| **Tarefas Vencidas (Aceitas)** | **4 / 8** (`storage`, `timeline`, `history`, `integration`) | **4 / 8** (`like`, `dislike`, `dedup`, `privacy`) | **Empate (4 × 4)** |
| **Custo Produtivo Total (8 tarefas)** | **US$ 6,24** *(US$ 0,78/tarefa; bateu no teto de $0,70 em 4 tarefas)* | **US$ 4,57** *(US$ 0,57/tarefa na implementação + revisão)* | **🏆 `GPT-6.1 Terra` (27% mais barato no produtivo)** |
| **Custo de Reflexão Experimental** | **US$ 0,07** *(muitas chamadas cortadas antes da reflexão)* | **US$ 1,78** *(rodou reflexão com cache grande em 18 chamadas)* | **`GLM-5.3`** *(reflexão do Terra encareceu 39% a conta dele)* |
| **Velocidade e Disciplina de Ferramentas** | **189,2 min** (3h09m) · **1.201 tools** · **809k tokens saída** | **125,0 min** (2h05m) · **959 tools** · **196k tokens saída** | **🏆 `GPT-6.1 Terra` (34% mais rápido e 4x mais conciso)** |
| **Aprovação nos 5 Gates de Primeira** | Usou as 2 correções em 5 de 8 tarefas; quebrou testes em `storage`, `history` e `privacy`. | **Passou de 1ª sem nenhuma correção em 4 tarefas seguidas (`timeline`, `history`, `privacy`, `integration`)!** | **🏆 `GPT-6.1 Terra` (Muito mais estável nos gates)** |
| **Qualidade Visual / UX e Testes de Integração** | **Melhores interfaces para o usuário (`timeline` e `history`)** e **melhor suíte de integração final (`integration`)**. | Interfaces mais "técnicas/cruas" em `history`/`timeline`; excelente em lógica de regras, deduplicação e privacidade. | **🏆 `GLM-5.3` (Melhor UX e acabamento de produto)** |

#### Diagnóstico do Observador sobre os Implementadores:
1. **Por que o `GPT-6.1 Terra` foi mais barato no trabalho produtivo (US$ 4,57 vs. US$ 6,24) apesar de o preço por token da OpenAI ($1/$5) ser maior que o do GLM ($0,07/$1,40)?**
   * Porque o **Terra é 4x mais cirúrgico**: ele gerou apenas **196k tokens de saída** e releu **30,8M tokens de cache**, acertando os 5 gates **de primeira** nas últimas 4 tarefas (gastou apenas **US$ 0,23** na `privacy` e **US$ 0,15** na `integration`!).
   * Já o **GLM-5.3** gerou **809k tokens de saída** e releu **72,1M tokens de cache** ao longo de 1.201 chamadas de ferramentas, precisando das 2 rodadas extras de correção na maioria das tarefas.
2. **A armadilha oculta das "Reflexões Experimentais" no Terra (`US$ 1,78`):**
   * Quase **28% de todo o custo do `GPT-6.1 Terra` (US$ 1,78 de US$ 6,35)** não foi programando o app, e sim respondendo à pergunta de **reflexão experimental ao final de cada turno** (que reenviava todo o contexto acumulado da sessão para a OpenAI)! Desligar a reflexão em produção reduz o custo do Terra para **US$ 0,57 por tarefa**.
3. **O bug grave do Preview Compartilhado (`INC-4-022`):**
   * Nas duas primeiras tarefas, o preview da porta `3124` (Candidato A / GLM) estava apontando acidentalmente para o backend/configuração do Candidato B, fazendo parecer que o `like` do GLM não salvava. Após isolar os backends de preview (`preview-backends.ts`), comprovou-se que o GLM salvava e restaurava normalmente.

---

### 3.2 Duelo de Julgadores: `DeepSeek V4.1 Flash (1017)` vs. `Claude Haiku 5.5`

Na Etapa 4, os julgadores operaram no novo modo de **Pacote Fechado de Evidências (Zero Tools, 1 único turno)** avaliando também a matriz formal de **ADRs (Architecture Decision Records)**. O contraste entre os dois foi brutal:

| Métrica | `judge-a` — `deepseek/deepseek-v4.1-flash-1017` | `judge-b` — `anthropic/claude-haiku-5.5` |
| :--- | :--- | :--- |
| **Chamadas Concluídas** | **23 / 23 (100%)** | **22 / 23 (95,7%)** *(7 estouraram o teto de US$ 0,20)* |
| **Tempo Médio por Julgamento** | **20,6 segundos** (7,9 min no total) | **14,9 segundos** (5,7 min no total) |
| **Custo Produtivo Total (23 chamadas)** | **US$ 0,5524** (**US$ 0,024 por julgamento**) | **US$ 3,5484** (**US$ 0,154 por julgamento — 6,4x mais caro!**) |
| **Falsos Positivos / Lacunas de ADR** | **0 lacunas (`insufficient_evidence: 0`)** | **6 lacunas sem evidência** + **achados `major` contraditórios (`INC-19, 27, 31`)** |
| **Impacto no Fluxo da Etapa** | Preciso, barato e estável. | Disparou correções pagas desnecessárias e obrigou a criar `--override-judges` (usado em 4 tarefas!). |

#### Por que o `Claude Haiku 5.5` (que foi ótimo na Etapa 1) foi mal na Etapa 4?
1. **Explosão do Tamanho do Pacote (>100k tokens / ~400.000 caracteres):**
   * Na Etapa 1, o Haiku recebia apenas o `diff` (~15k tokens) e custava **US$ 0,02/chamada**.
   * Na Etapa 4, o `judge-packet.ts` empacotou todos os arquivos-fonte da revisão + dependências + ADRs, chegando a **400.000 caracteres (~120k a 240k tokens por chamada)**!
   * Acima de 100k tokens por requisição, o Haiku entra na faixa de preço mais cara (e cobrou 5,50M de tokens como `cacheWrite` sem reaproveitar `cacheRead` entre candidatos diferentes), saltando de US$ 0,02 para **US$ 0,15 a US$ 0,25 por chamada** e consumindo **US$ 3,70 (quase 25% do custo da etapa inteira!)**.
2. **Degradação Cognitiva do Haiku em Contexto Longo (>100k tokens):**
   * Enquanto o `DeepSeek V4.1 Flash 1017` manteve a atenção afiada nos 150k tokens do pacote, o `Haiku 5.5` começou a sofrer de *"lost-in-the-middle"*: dizia que faltava evidência de arquivos que estavam dentro do pacote e classificava descrições normais como `major` (`INC-4-019`, `027`, `031`).
   * **Conclusão clara:** Para pacotes fechados grandes (>60k tokens), o **`DeepSeek V4.1 Flash 1017` é 6,4x mais barato e muito mais preciso que o `Haiku 5.5`**. Se o Haiku (ou o Gemini 3.8 Flash) for mantido como 2º juiz, o pacote enviado a ele deve conter apenas o **`diff` + arquivos diretamente modificados + saída dos gates (<40k tokens)**, ou exigir citação obrigatória de `arquivo + trecho` para qualquer achado `major`/`blocker`.

---

## 4. Raio-X por Tarefa da Etapa 4: Custos, Vencedores e Efeito do Dimensionamento

| # | Tarefa (`taskId`) | Chamadas | Custo `GLM-5.3` (A) | Custo `Terra` (B) | Custo `DeepSeek` (Juiz A) | Custo `Haiku` (Juiz B) | Custo Produtivo | Custo Reflexão | Total da Tarefa | Candidato Vencedor e Modo de Aceite |
| :-: | :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| **1** | `curation-storage` | 16 | US$ 1,1575 | US$ 0,9610 | US$ 0,0578 | US$ 0,3509 | **US$ 2,5272** | US$ 0,3325 | **US$ 2,8596** | **A (`GLM-5.3`)** — c/ ajuste manual; B falhou gates |
| **2** | `curation-like` | 15 | US$ 0,5129 | US$ 1,0613 | US$ 0,0793 | US$ 0,4895 | **US$ 2,1429** | US$ 0,2851 | **US$ 2,4280** | **B (`Terra`)** — c/ ajuste manual |
| **3** | `curation-dislike` | 8 | US$ 0,2988 | US$ 0,4906 | US$ 0,0594 | US$ 0,4933 | **US$ 1,3421** | US$ 0,2691 | **US$ 1,6112** | **B (`Terra`)** — 100% autônomo |
| **4** | `curation-dedup` | 17 | US$ 1,0567 | US$ 0,7011 | US$ 0,1331 | US$ 0,8271 | **US$ 2,7180** | US$ 0,4092 | **US$ 3,1272** | **B (`Terra`)** — rebase manual sobre timeline A + override |
| **5** | `curation-timeline` | 8 | US$ 0,7191 | US$ 0,3749 | US$ 0,0732 | US$ 0,4518 | **US$ 1,6191** | US$ 0,2251 | **US$ 1,8442** | **A (`GLM-5.3`)** — melhor UX; override do juiz |
| **6** | `curation-history` | 12 | US$ 1,0563 | US$ 0,6056 | US$ 0,0560 | US$ 0,3503 | **US$ 2,0682** | US$ 0,2899 | **US$ 2,3581** | **A (`GLM-5.3`)** — melhor UX; ajuste manual + override |
| **7** | `curation-privacy` *(escopo mínimo)* | 6 | US$ 1,0535 | **US$ 0,2277** | US$ 0,0410 | US$ 0,2573 | **US$ 1,5795** | US$ 0,1080 | **US$ 1,6875** | **B (`Terra`)** — passou de 1ª sem correções + override |
| **8** | `curation-integration` *(escopo mínimo)* | 7 | **US$ 0,3826** | **US$ 0,1499** | US$ 0,0525 | US$ 0,3281 | **US$ 0,9131** | US$ 0,1363 | **US$ 1,0494** | **A (`GLM-5.3`)** — 100% autônomo, sem override |
| — | **Total Etapa 4 (8 tarefas)** | **89** | **US$ 6,2374** | **US$ 4,5721** | **US$ 0,5523** | **US$ 3,5483** | **US$ 14,9101** | **US$ 2,0552** | **US$ 16,9652** | **8/8 entregues (`4 A` × `4 B`)** |

### O Grande Aprendizado das Tarefas 7 e 8 (`scope-reduction.json`):
Olhe para a última linha da tabela (`curation-integration`, com escopo enxuto de 2–3 critérios objetivos):
* O **`GLM-5.3` gastou US$ 0,38**, o **`GPT-6.1 Terra` gastou US$ 0,15** e o **`DeepSeek` gastou US$ 0,05** (os três juntos somaram apenas **US$ 0,58**, enquanto só o Haiku sozinho cobrou US$ 0,33!).
* Ambos os candidatos passaram nos 5 gates **de primeira e sem nenhuma rodada de correção**.

---

## 5. Comparativo Geral de Todas as Etapas (Etapas 0 a 4)

| Etapa | Formato do Harness | Escopo Entregue | Chamadas | Custo Claude | Custo Codex | Custo Unificado (Produtivo) | Custo Total da Etapa |
| :---: | :--- | :--- | :---: | ---: | ---: | ---: | ---: |
| **0 (`0-setup`)** | 2 Harnesses separados | 8 features / 1 task | 101 | US$ 16,26 | US$ 1,60 | — | **US$ 17,86** |
| **1 (`1-base`)** | 2 Harnesses separados | 14 features / 3 tasks | 258 | US$ 32,94 | US$ 2,59 | — | **US$ 35,53** |
| **2 (`2-registro`)** | 2 Harnesses separados | 10 features / 2 tasks | 135 | US$ 15,10 | US$ 2,98 | — | **US$ 18,08** |
| **3 (`3-insights`)** | **1 Harness Unificado (Duelo A/B)** | **2 tarefas × 2 candidatos** | 29 | — | — | **US$ 10,23** | **US$ 10,23** |
| **4 (`4-curadoria`)** | **1 Harness Unificado (Duelo A/B + ADRs)** | **8 tarefas × 2 candidatos** | 89 | — | — | **US$ 14,91** *(+ $2,06 reflexões)* | **US$ 16,97** |

---

## 6. Recomendações Diretas do Observador para a Etapa 5 (`5-pwa-push`)

Com base nos números exatos da Etapa 4 e no plano da retrospectiva:

1. **Manter a dupla de Implementadores `GLM-5.3` (A) e `GPT-6.1 Terra` (B), mas desligar as Reflexões Automáticas do Terra:**
   * O duelo `GLM-5.3` vs. `GPT-6.1 Terra` provou ser o casamento perfeito: o Terra garante que sempre haja um candidato com gates 100% verdes de primeira (alta confiabilidade técnica), enquanto o GLM frequentemente entrega uma UI e suíte de integração melhores (4 × 4).
   * Desligar a fase `reflection` nas chamadas normais economiza **US$ 2,05 por etapa** imediatamente.
2. **Trocar o `Claude Haiku 5.5` no Papel de Julgador (ou cortar o pacote para <40k tokens) e usar Schema Nativo (`response_format`):**
   * O Haiku custou **US$ 3,70 (6,4x mais que o DeepSeek)** e ainda foi o responsável pelos falsos bloqueios sem evidência (`INC-19, 27, 31`).
   * Substituir o Haiku no `judge-b` por **`google/gemini-3.8-flash`** (com pacote enxuto + `response_format: json_schema` para eliminar os 23 casos de reparo de JSON) ao lado do **`deepseek/deepseek-v4.1-flash-1017`** (`judge-a`) vai reduzir o custo total de julgamento de US$ 4,31 para **~US$ 1,10 na etapa inteira** e acabar com os falsos bloqueios.
3. **Exigir Evidência Verificável (`arquivo` + `trecho`) para Qualquer Achado `major`/`blocker` do Juiz:**
   * Se um julgador apontar um `major` sem citar o arquivo exato ou em contradição com o próprio texto (como quando diz *"implementação correta, sem problemas"* e marca `severity: major`), o validador (`judge-response.ts`) deve rebaixar automaticamente para `minor`/`insufficient_evidence` sem bloquear o candidato nem disparar correção paga.
4. **Automatizar o Preflight de Chaves/Saldo (`401`/`402`) e o Rebase entre Tarefas Sequenciais:**
   * Checar `GET /api/v1/key` (OpenRouter) e um ping na OpenAI antes do `run` evita paradas por `401/402` no meio de uma tarefa.
   * E como toda tarefa aceita avança o `HEAD` da branch, o `runner` nunca deve iniciar a tarefa $N+1$ na base antiga da tarefa $N$ (ou deve rodar `git rebase` automático na worktree antes dos gates), eliminando o cherry-pick manual que foi necessário em `curation-dedup`.
